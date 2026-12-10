import * as React from 'react';
import { CustomSvgIcon } from '../customIcons/CustomSvgIcon.js';

export function TeamsIcon(props: JSX.IntrinsicElements['svg']) {
  return (
    <CustomSvgIcon viewBox="0 0 20 20" fill="none" {...props}>
      <path
        d="M8.25 9.1a2.15 2.15 0 1 0 0-4.3 2.15 2.15 0 0 0 0 4.3ZM4.2 14.8c.2-2.05 1.85-3.45 4.05-3.45s3.85 1.4 4.05 3.45"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M13.15 8.7a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4ZM14.35 11.45c1.35.45 2.25 1.45 2.45 3.35"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </CustomSvgIcon>
  );
}
