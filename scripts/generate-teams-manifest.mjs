#!/usr/bin/env node

// Writes one sideload manifest. A Teams package is static JSON: it cannot
// read TEAMS_APP_ID at install time. This script bakes that id into id,
// bots[].botId, and webApplicationInfo.id. The files are gitignored so a
// stale id is not committed.
//
//   node scripts/generate-teams-manifest.mjs --target dev config/staging
//   node scripts/generate-teams-manifest.mjs --target prod config/prod
//
// --target dev writes teams/jobnav/manifest.dev.json named "JobNav Comments Dev".
// --target prod writes teams/jobnav/manifest.prod.json named "JobNav Comments".
// TEAMS_APP_ID is read from the dotenv file. There is no hardcoded id. The
// script fails if the id is unset or not a GUID. It never reads a client
// secret, tenant id, or credential id.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TARGETS = {
  dev: {
    file: 'manifest.dev.json',
    displayName: 'JobNav Comments Dev',
    full: 'Share a JobNav Comments thread into a Teams channel and keep replies in sync. Dev package: sideload or upload to a dev tenant catalog. Do not submit this package to the Teams store.',
  },
  prod: {
    file: 'manifest.prod.json',
    displayName: 'JobNav Comments',
    full: 'Share a JobNav Comments thread into a Teams channel and keep replies in sync.',
  },
};

function usage() {
  return [
    'Usage: node scripts/generate-teams-manifest.mjs --target dev|prod <dotenv-file>',
    'Example: node scripts/generate-teams-manifest.mjs --target dev config/staging',
    'Reads TEAMS_APP_ID from that file. --target chooses the package name and output file.',
  ].join('\n');
}

function loadEnvFile(filePath) {
  let text;
  try {
    text = readFileSync(filePath, 'utf8');
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not read env file ${filePath}: ${detail}`);
  }
  const values = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const eq = line.indexOf('=');
    if (eq <= 0) {
      continue;
    }
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

function parseArgs(argv) {
  let target;
  const positionals = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--target') {
      target = argv[i + 1];
      i++;
      continue;
    }
    if (arg.startsWith('--target=')) {
      target = arg.slice('--target='.length);
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      return { help: true };
    }
    positionals.push(arg);
  }
  return { target, envFile: positionals[0], extra: positionals.slice(1) };
}

function appId(values) {
  const value = values.TEAMS_APP_ID;
  if (!value) {
    throw new Error(
      'TEAMS_APP_ID is unset in the dotenv file. Example: node scripts/generate-teams-manifest.mjs --target dev config/staging',
    );
  }
  if (!GUID.test(value)) {
    throw new Error('TEAMS_APP_ID must be an Entra application GUID');
  }
  return value.toLowerCase();
}

function manifest({ id, displayName, full }) {
  return {
    $schema:
      'https://developer.microsoft.com/en-us/json-schemas/teams/v1.17/MicrosoftTeams.schema.json',
    manifestVersion: '1.17',
    version: '1.0.0',
    id,
    developer: {
      name: 'Payscale Inc',
      websiteUrl: 'https://payscale.com',
      privacyUrl: 'https://payscale.com/privacy',
      termsOfUseUrl: 'https://payscale.com/terms',
    },
    name: {
      short: displayName,
      full: displayName,
    },
    description: {
      short: 'Share JobNav Comments conversations in Teams',
      full,
    },
    icons: {
      color: 'color.png',
      outline: 'outline.png',
    },
    accentColor: '#B399F8',
    bots: [
      {
        botId: id,
        scopes: ['team', 'personal'],
        supportsFiles: true,
        isNotificationOnly: false,
      },
    ],
    webApplicationInfo: {
      id,
      resource: 'https://RscBasedStoreApp',
    },
    authorization: {
      permissions: {
        resourceSpecific: [
          {
            name: 'ChannelMessage.Read.Group',
            type: 'Application',
          },
          {
            name: 'ChannelMessage.Send.Group',
            type: 'Application',
          },
        ],
      },
    },
  };
}

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  console.log(usage());
  process.exit(0);
}
if (
  !args.target ||
  !TARGETS[args.target] ||
  !args.envFile ||
  args.extra.length
) {
  console.error(usage());
  process.exit(1);
}

const target = TARGETS[args.target];
const id = appId(loadEnvFile(args.envFile));
const root = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'teams',
  'jobnav',
);
const path = join(root, target.file);
writeFileSync(
  path,
  `${JSON.stringify(
    manifest({
      id,
      displayName: target.displayName,
      full: target.full,
    }),
    null,
    2,
  )}\n`,
);
console.log(`wrote ${path}`);
