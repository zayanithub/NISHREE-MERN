import logo from '../assets/Nishree Attire Navbar Logo.webp';

export function PrintableBrandHeader({
  storeName = 'Nishree Attire',
  address = '',
  gstin = '',
  supportEmail = '',
  supportPhone = '',
  compact = false,
  className = '',
}) {
  return (
    <header className={`print-brand-header${compact ? ' is-compact' : ''}${className ? ` ${className}` : ''}`}>
      <div className="print-brand-lockup">
        <img className="print-brand-logo" src={logo} alt="" />
        <strong className="print-brand-name">{storeName || 'Nishree Attire'}</strong>
      </div>
      <div className="print-brand-details">
        {address && <span className="print-brand-address">{address}</span>}
        {(supportPhone || supportEmail) && (
          <span className="print-brand-contact">
            {[supportPhone, supportEmail].filter(Boolean).join(' · ')}
          </span>
        )}
        {gstin && <span className="print-brand-gstin">GSTIN: {gstin}</span>}
      </div>
    </header>
  );
}

export function PrintableBrandFooter({
  storeName = 'Nishree Attire',
  note = '',
  supportEmail = '',
  supportPhone = '',
  className = '',
}) {
  return (
    <footer className={`print-brand-footer${className ? ` ${className}` : ''}`}>
      <span>{note || `Thank you for choosing ${storeName || 'Nishree Attire'}.`}</span>
      <span className="print-brand-footer-details">
        {[supportPhone, supportEmail].filter(Boolean).join(' · ')}
      </span>
      <strong>{storeName || 'Nishree Attire'}</strong>
    </footer>
  );
}
