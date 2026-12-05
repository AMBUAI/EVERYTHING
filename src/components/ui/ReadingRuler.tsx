import React, {useEffect, useState} from 'react';
import {useApp} from '../../storage/settingsContext';

const RULER_COLORS: Record<string, {border: string; rgb: string}> = {
  amber: {border: '#d97706', rgb: '251, 191, 36'},
  sky: {border: '#0284c7', rgb: '56, 189, 248'},
  emerald: {border: '#059669', rgb: '52, 211, 153'},
  rose: {border: '#e11d48', rgb: '251, 113, 133'},
  slate: {border: '#475569', rgb: '148, 163, 184'},
};

export const ReadingRuler: React.FC = () => {
  const {settings} = useApp();
  const [pointerY, setPointerY] = useState(240);

  useEffect(() => {
    if (!settings.readingRulerEnabled || settings.readingRulerTop != null) return;
    const onMove = (e: MouseEvent) => setPointerY(e.clientY);
    const onTouch = (e: TouchEvent) => {
      if (e.touches[0]) setPointerY(e.touches[0].clientY);
    };
    window.addEventListener('mousemove', onMove, {passive: true});
    window.addEventListener('touchmove', onTouch, {passive: true});
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('touchmove', onTouch);
    };
  }, [settings.readingRulerEnabled, settings.readingRulerTop]);

  if (!settings.readingRulerEnabled) return null;

  const height = Math.max(24, Math.min(140, settings.readingRulerHeight ?? 44));
  const opacity = Math.max(0.05, Math.min(0.6, settings.readingRulerOpacity ?? 0.16));
  const theme = RULER_COLORS[settings.readingRulerColor || 'amber'] || RULER_COLORS.amber;
  const centerY = settings.readingRulerTop != null ? settings.readingRulerTop : pointerY;

  return (
    <div
      aria-hidden="true"
      className="fixed left-0 right-0 pointer-events-none z-40 border-y-2"
      style={{
        top: Math.max(0, centerY - height / 2),
        height,
        borderColor: theme.border,
        backgroundColor: `rgba(${theme.rgb}, ${opacity})`,
      }}
    />
  );
};
