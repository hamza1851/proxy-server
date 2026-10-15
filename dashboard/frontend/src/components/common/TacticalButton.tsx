import React from 'react';
import { cn } from '../../lib/utils.js';
import { useDashboard } from '../../context/DashboardContext.js';

interface TacticalButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'cyan' | 'danger' | 'success' | 'outline' | 'ghost' | 'amber';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  active?: boolean;
}

const TONE = {
  cyan: 'cyan',
  danger: 'red',
  success: 'green',
  outline: 'ghost',
  ghost: 'ghost',
  amber: 'amber'
} as const;

export const TacticalButton: React.FC<TacticalButtonProps> = ({
  children,
  className,
  variant = 'cyan',
  size = 'md',
  active = false,
  onClick,
  disabled,
  type = 'button',
  ...props
}) => {
  const { playBeep } = useDashboard();

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    playBeep(variant === 'danger' ? 400 : 900, 0.04);
    onClick?.(e);
  };

  return (
    <button
      type={type}
      className={cn('cp-btn', className)}
      data-tone={TONE[variant]}
      data-variant={active ? 'solid' : undefined}
      data-size={size === 'sm' ? 'sm' : size === 'icon' ? 'icon' : undefined}
      onClick={handleClick}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
};
