import React from 'react';

interface GlassPanelProps {
  children: React.ReactNode;
  className?: string;
  subtle?: boolean;
}

export const GlassPanel: React.FC<GlassPanelProps> = ({
  children,
  className = '',
  subtle = false,
}) => {
  return (
    <div
      className={`${subtle ? 'glass-panel-subtle' : 'glass-panel'} rounded-3xl ${className}`}
    >
      {children}
    </div>
  );
};
