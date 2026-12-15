import { useEffect, useRef } from 'react';
import Icon from './Icon.jsx';

/** Native <dialog> wrapper: closes on backdrop click and Esc. */
export default function Modal({ open, onClose, wide, labelledBy, children }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { d.showModal?.() ?? d.setAttribute('open', ''); document.documentElement.classList.add('modal-open'); }
    if (!open && d.open) { d.close?.(); document.documentElement.classList.remove('modal-open'); }
  }, [open]);
  useEffect(() => () => document.documentElement.classList.remove('modal-open'), []);
  return (
    <dialog ref={ref} className={'modal' + (wide ? ' modal-wide' : '')} aria-labelledby={labelledBy}
      onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div>
        <button className="modal-x" type="button" onClick={onClose} aria-label="बंद करें"><Icon name="close" /></button>
        {children}
      </div>
    </dialog>
  );
}
