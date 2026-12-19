import React, { useEffect } from 'react';
import { X, AlertCircle, RefreshCw } from 'lucide-react';
import logoUrl from '../../assets/logo.svg';

export function BrandLogo({ showTagline = false, light = false, size = 'md' }) {
  const iconSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  return (
    <div className="flex items-center gap-2.5">
      <img src={logoUrl} alt="ElderCare logo" className={`${iconSize} shrink-0 rounded-xl`} />
      <div className="leading-tight">
        <div className={`font-bold tracking-tight ${size === 'lg' ? 'text-2xl' : 'text-xl'} ${light ? 'text-white' : 'text-primary'}`}>
          Elder<span className="text-secondary">Care</span>
        </div>
        {showTagline && (
          <p className={`text-xs ${light ? 'text-white/75' : 'text-ink-muted'}`}>
            Simplifying Medication Care
          </p>
        )}
      </div>
    </div>
  );
}

const BUTTON_VARIANTS = {
  primary: 'bg-primary text-white hover:bg-primary-light focus-visible:ring-primary/40',
  secondary: 'bg-secondary text-white hover:bg-secondary-dark focus-visible:ring-secondary/40',
  outline: 'border border-border bg-surface text-ink hover:bg-primary-50 focus-visible:ring-primary/30',
  ghost: 'text-ink-muted hover:bg-primary-50 hover:text-primary focus-visible:ring-primary/20',
  success: 'bg-success text-white hover:bg-success-dark focus-visible:ring-success/40',
  danger: 'bg-danger text-white hover:bg-danger-dark focus-visible:ring-danger/40',
  dangerOutline: 'border border-danger/30 bg-danger-light text-danger-dark hover:bg-danger hover:text-white focus-visible:ring-danger/30',
};

const BUTTON_SIZES = {
  sm: 'min-h-[38px] px-3 py-1.5 text-sm',
  md: 'min-h-[44px] px-4 py-2.5 text-sm',
  lg: 'min-h-[48px] px-6 py-3 text-base',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  loading = false,
  disabled = false,
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors duration-150 focus:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-60 ${BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary} ${BUTTON_SIZES[size] || BUTTON_SIZES.md} ${className}`}
      {...props}
    >
      {loading && (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {children}
    </button>
  );
}

export function Card({ children, className = '', padding = 'p-5' }) {
  return (
    <div className={`rounded-2xl border border-border bg-surface shadow-card ${padding} ${className}`}>
      {children}
    </div>
  );
}

const BADGE_VARIANTS = {
  success: 'bg-success-light text-success-dark border-success/25',
  warning: 'bg-warning-light text-warning-dark border-warning/30',
  danger: 'bg-danger-light text-danger-dark border-danger/25',
  primary: 'bg-primary-50 text-primary border-primary/20',
  secondary: 'bg-secondary-50 text-secondary-dark border-secondary/30',
  neutral: 'bg-slate-100 text-ink-muted border-slate-200',
};

export function Badge({ children, variant = 'neutral', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${BADGE_VARIANTS[variant] || BADGE_VARIANTS.neutral} ${className}`}
    >
      {children}
    </span>
  );
}

export function Input({ label, error, helperText, className = '', id, ...props }) {
  const inputId = id || props.name;
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-ink">
          {label}
          {props.required && <span className="ml-0.5 text-danger">*</span>}
        </label>
      )}
      <input
        id={inputId}
        className={`min-h-[44px] w-full rounded-xl border bg-surface px-3.5 py-2 text-base text-ink placeholder:text-ink-light transition-colors duration-150 focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20 disabled:bg-background disabled:text-ink-muted ${error ? 'border-danger' : 'border-border'} ${className}`}
        {...props}
      />
      {error && <p className="mt-1 text-xs font-medium text-danger">{error}</p>}
      {!error && helperText && <p className="mt-1 text-xs text-ink-muted">{helperText}</p>}
    </div>
  );
}

export function Select({ label, error, helperText, children, className = '', id, ...props }) {
  const selectId = id || props.name;
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={selectId} className="mb-1.5 block text-sm font-medium text-ink">
          {label}
          {props.required && <span className="ml-0.5 text-danger">*</span>}
        </label>
      )}
      <select
        id={selectId}
        className={`min-h-[44px] w-full rounded-xl border bg-surface px-3.5 py-2 text-base text-ink transition-colors duration-150 focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20 disabled:bg-background ${error ? 'border-danger' : 'border-border'} ${className}`}
        {...props}
      >
        {children}
      </select>
      {error && <p className="mt-1 text-xs font-medium text-danger">{error}</p>}
      {!error && helperText && <p className="mt-1 text-xs text-ink-muted">{helperText}</p>}
    </div>
  );
}

export function Textarea({ label, error, className = '', id, rows = 3, ...props }) {
  const areaId = id || props.name;
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={areaId} className="mb-1.5 block text-sm font-medium text-ink">
          {label}
          {props.required && <span className="ml-0.5 text-danger">*</span>}
        </label>
      )}
      <textarea
        id={areaId}
        rows={rows}
        className={`w-full rounded-xl border bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-ink-light transition-colors duration-150 focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20 ${error ? 'border-danger' : 'border-border'} ${className}`}
        {...props}
      />
      {error && <p className="mt-1 text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, children, footer, maxWidth = 'max-w-lg' }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-primary-dark/50 backdrop-blur-[1px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className={`relative z-10 flex max-h-[90vh] w-full ${maxWidth} flex-col rounded-2xl border border-border bg-surface shadow-xl`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-primary">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-ink-muted">{subtitle}</p>}
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-primary-50 hover:text-primary"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border bg-background/60 px-6 py-3.5 rounded-b-2xl">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = 'Please confirm',
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmVariant = 'primary',
  loading = false,
  children,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      maxWidth="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={confirmVariant} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {message && <p className="text-base text-ink">{message}</p>}
      {children}
    </Modal>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface px-6 py-12 text-center">
      {Icon && (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-50 text-primary">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <h3 className="text-base font-bold text-primary">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-ink-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Loader({ label = 'Loading…' }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-ink-muted">
      <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-primary-100 border-t-primary" />
      <p className="mt-3 text-sm font-medium">{label}</p>
    </div>
  );
}

export function SkeletonRows({ rows = 5 }) {
  return (
    <div className="space-y-3 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-14 rounded-xl bg-slate-200/70" />
      ))}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-danger/25 bg-danger-light px-6 py-10 text-center">
      <AlertCircle className="mb-2 h-8 w-8 text-danger" />
      <h3 className="text-base font-bold text-danger-dark">Unable to load data</h3>
      <p className="mt-1 max-w-md text-sm text-ink">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-4 bg-white">
          <RefreshCw className="h-4 w-4" /> Try again
        </Button>
      )}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-primary">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-ink-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}
