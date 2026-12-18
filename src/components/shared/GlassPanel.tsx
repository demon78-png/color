import React from 'react';

interface GlassPanelProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  subtle?: boolean;
  interactive?: boolean;
}

export const GlassPanel: React.FC<GlassPanelProps> = ({
  children,
  className = '',
  subtle = false,
  interactive = false,
  ...rest
}) => {
  return (
    <div
      {...rest}
      className={`${subtle ? 'glass-panel-subtle' : 'glass-panel'} ${
        interactive ? 'surface-card-interactive' : ''
      } rounded-3xl ${className}`}
    >
      {children}
    </div>
  );
};
