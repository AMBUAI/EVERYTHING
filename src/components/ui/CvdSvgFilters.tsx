import React from 'react';

export const CvdSvgFilters: React.FC = () => (
  <svg className="hidden" aria-hidden="true">
    <defs>
      <filter id="cvd-protanopia">
        <feColorMatrix
          type="matrix"
          values="0.567 0.433 0 0 0  0.558 0.442 0 0 0  0 0.242 0.758 0 0  0 0 0 1 0"
        />
      </filter>
      <filter id="cvd-deuteranopia">
        <feColorMatrix
          type="matrix"
          values="0.625 0.375 0 0 0  0.700 0.300 0 0 0  0 0.300 0.700 0 0  0 0 0 1 0"
        />
      </filter>
      <filter id="cvd-tritanopia">
        <feColorMatrix
          type="matrix"
          values="0.950 0.050 0 0 0  0 0.433 0.567 0 0  0 0.475 0.525 0 0  0 0 0 1 0"
        />
      </filter>
    </defs>
  </svg>
);
