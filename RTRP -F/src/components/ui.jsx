/* Design system: every screen is built from these pieces. */
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, CircleAlert, Info, Loader2, X } from 'lucide-react';
import { cx } from '../lib/format';

const BUTTON = {
  primary: 'bg-brand text-on hover:bg-brand-dark disabled:bg-track disabled:text-mute disabled:opacity-100!',
  outline: 'border border-edge bg-panel text-ink hover:border-mute',
  ghost: 'text-soft hover:bg-fill hover:text-ink',
  danger: 'border border-edge bg-panel text-risk hover:bg-risk-soft',
};
export function Button({ variant = 'primary', small, busy, to, icon: Icon, className, children, ...rest }) {
  const classes = cx('inline-flex items-center justify-center gap-2 rounded-lg text-center font-semibold transition-colors disabled:opacity-55', small ? 'min-h-9 px-3 py-1.5 text-sm' : 'min-h-11 px-4.5 py-2.5', BUTTON[variant], className);
  const inner = <>{busy ? <Loader2 size={17} className="animate-spin" aria-hidden /> : Icon && <Icon size={17} aria-hidden className="shrink-0" />}{children}</>;
  if (to) return <Link to={to} className={classes} {...rest}>{inner}</Link>;
  return <button type="button" className={classes} {...rest} disabled={busy || rest.disabled}>{inner}</button>;
}

const TONE = {
  neutral: 'bg-fill text-soft', brand: 'bg-brand-soft text-brand-dark', win: 'bg-win-soft text-win', warn: 'bg-warn-soft text-warn', risk: 'bg-risk-soft text-risk',
};
export function Badge({ tone = 'neutral', icon: Icon, children, className }) {
  return <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold leading-none', TONE[tone], className)}>{Icon && <Icon size={13} aria-hidden />}{children}</span>;
}

export function Notice({ tone = 'brand', title, children, className }) {
  const Icon = { brand: Info, win: Check, warn: AlertTriangle, risk: CircleAlert }[tone];
  return (
    <div className={cx('flex gap-3 rounded-lg p-4', TONE[tone === 'brand' ? 'neutral' : tone], className)}>
      <Icon size={19} className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0">{title && <p className="font-semibold">{title}</p>}<div className={title ? 'mt-0.5' : ''}>{children}</div></div>
    </div>
  );
}

export function Field({ label, hint, children, className }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block font-semibold">{label}</label>
      {children(id)}
      {hint && <p className="mt-1.5 text-sm text-mute">{hint}</p>}
    </div>
  );
}
export function Input({ label, hint, className, onValue, textarea, ...rest }) {
  const Tag = textarea ? 'textarea' : 'input';
  return <Field label={label} hint={hint} className={className}>{(id) => <Tag id={id} className="input" onChange={(e) => onValue(e.target.value)} {...rest} value={rest.value ?? ''} />}</Field>;
}
export function Select({ label, hint, className, options, onValue, ...rest }) {
  return (
    <Field label={label} hint={hint} className={className}>
      {(id) => <select id={id} className="input" onChange={(e) => onValue(e.target.value)} {...rest}>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>}
    </Field>
  );
}
export function Toggle({ label, hint, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <span><span className="font-semibold">{label}</span>{hint && <span className="block text-sm text-mute">{hint}</span>}</span>
      <input type="checkbox" role="switch" checked={Boolean(checked)} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden className={cx('mt-0.5 flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors peer-focus-visible:outline-[2.5px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand', checked ? 'bg-brand' : 'bg-edge')}>
        <span className={cx('size-5 rounded-full bg-on transition-transform', checked && 'translate-x-5')} />
      </span>
    </label>
  );
}
/* Single or multiple choice, shown as buttons. */
export function Choice({ label, options, value, onChange, multiple, hideLabel, quiet }) {
  const on = (v) => (multiple ? value.includes(v) : value === v);
  const pick = (v) => onChange(multiple ? (on(v) ? value.filter((x) => x !== v) : [...value, v]) : v);
  return (
    <fieldset>
      <legend className={hideLabel ? 'sr-only' : 'mb-2 font-semibold'}>{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, text]) => (
          <button key={String(v)} type="button" aria-pressed={on(v)} onClick={() => pick(v)} className={cx('min-h-10 rounded-lg border px-4 py-1.5 text-sm font-semibold transition-colors', on(v) ? (quiet === v ? 'border-edge bg-track text-ink' : 'border-brand bg-brand text-on') : 'border-edge bg-panel text-soft hover:border-edge hover:text-ink')}>{text}</button>
        ))}
      </div>
    </fieldset>
  );
}

export function Progress({ value, label, tone = 'brand', className }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} className={cx('h-2 overflow-hidden rounded-full bg-track', className)}>
      <div className={cx('grow h-full rounded-full', { brand: 'bg-brand', win: 'bg-win', warn: 'bg-warn' }[tone])} style={{ width: `${value}%` }} />
    </div>
  );
}

export function Tabs({ tabs, value, onChange, label }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line">
      {tabs.map(([key, text, count]) => (
        <button key={key} type="button" role="tab" aria-selected={value === key} onClick={() => onChange(key)} className={cx('-mb-px min-h-11 whitespace-nowrap border-b-2 px-3.5 font-semibold', value === key ? 'border-brand text-brand-dark' : 'border-transparent text-mute hover:text-ink')}>
          {text}{count !== undefined && <span className="num ml-1.5 text-sm opacity-80">{count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === ref.current && onClose()} className={cx('m-auto! max-h-[92dvh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-card border border-line bg-panel p-0 text-ink', wide ? 'max-w-5xl' : 'max-w-xl')}>
      {open && (
        <div className="p-5 sm:p-7">
          <div className="mb-5 flex items-start justify-between gap-4">
            <h2 id={id} className="text-xl">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="-m-2 rounded-lg p-2 text-mute hover:bg-fill hover:text-ink"><X size={20} /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/* A small explanation that works with hover, focus and tap. */
export function Tooltip({ text, children }) {
  const [shift, setShift] = useState(null); // null when closed, else how far to move left to stay on screen
  const ref = useRef(null);
  const id = useId();
  const open = () => setShift(Math.min(0, document.documentElement.clientWidth - 256 - ref.current.getBoundingClientRect().left));
  const close = () => setShift(null);
  return (
    <span ref={ref} className="relative inline-flex" onMouseEnter={open} onMouseLeave={close}>
      <button type="button" aria-describedby={shift === null ? undefined : id} onFocus={open} onBlur={close} onClick={open} onKeyDown={(e) => e.key === 'Escape' && close()} className="inline-flex min-h-6 cursor-help items-center rounded-full">{children}</button>
      {shift !== null && <span role="tooltip" id={id} style={{ left: shift }} className="absolute bottom-full z-20 mb-2 w-60 rounded-lg bg-ink px-3 py-2 text-left text-sm font-normal text-on">{text}</span>}
    </span>
  );
}

export function Empty({ icon: Icon, title, children, action }) {
  return (
    <div className="rounded-card border border-dashed border-edge px-6 py-10 text-center">
      {Icon && <Icon size={26} className="mx-auto mb-3 text-mute" aria-hidden />}
      <p className="text-lg font-semibold">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-mute">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
export function ErrorState({ error, retry }) {
  return (
    <div role="alert" className="rounded-card border border-edge bg-risk-soft px-6 py-8 text-center">
      <p className="text-lg font-semibold">{error.status === 404 ? 'We could not find this' : 'This did not load'}</p>
      <p className="mt-1 text-soft">{error.message}</p>
      {retry && error.status !== 404 && <Button className="mt-5" variant="outline" onClick={retry}>Try again</Button>}
    </div>
  );
}
export function Loading({ rows = 3 }) {
  return <div role="status" aria-label="Loading" className="space-y-4">{Array.from({ length: rows }, (_, i) => <div key={i} className={cx('skeleton', i ? 'h-28' : 'h-44')} />)}</div>;
}
/* One place for loading and error handling around useLoad. */
export function Loaded({ state, rows, children }) {
  if (state.data) return children(state.data);
  if (state.error) return <ErrorState error={state.error} retry={state.reload} />;
  return <Loading rows={rows} />;
}

export function PageHead({ title, children, action }) {
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0 max-w-2xl"><h1>{title}</h1>{children && <p className="mt-1 text-mute">{children}</p>}</div>
      {action}
    </header>
  );
}
export function Section({ title, hint, action, children, className }) {
  return (
    <section className={className}>
      <div className="mb-3 flex items-baseline justify-between gap-3"><div><h2>{title}</h2>{hint && <p className="text-sm text-mute">{hint}</p>}</div>{action}</div>
      {children}
    </section>
  );
}
export function Avatar({ name, size = 40 }) {
  const initials = String(name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return <span aria-hidden className="flex shrink-0 items-center justify-center rounded-full bg-brand-soft font-bold text-brand-dark" style={{ width: size, height: size, fontSize: size * 0.36 }}>{initials}</span>;
}
export function Checklist({ items }) {
  return (
    <ul className="space-y-2">
      {items.map((i) => (
        <li key={i.label} className="flex gap-2.5">
          <span className={cx('mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full', i.pass ? 'bg-win text-on' : 'border-2 border-edge')}>{i.pass && <Check size={13} strokeWidth={3} aria-hidden />}</span>
          <span><span className="sr-only">{i.pass ? 'Done: ' : 'Not yet: '}</span>{i.label}{i.tip && <span className="block text-sm text-mute">{i.tip}</span>}</span>
        </li>
      ))}
    </ul>
  );
}
export const TextLinkRow = ({ text, to, link }) => <p className="mt-5 text-center text-soft">{text} <Link to={to} className="link">{link}</Link></p>;
