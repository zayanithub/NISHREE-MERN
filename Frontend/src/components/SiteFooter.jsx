import { Mail, MapPin, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
import logo from '../assets/Nishree Attire Navbar Logo.png';
import { useStoreSettings } from '../settings/useStoreSettings';
import ResponsiveImage from './ResponsiveImage';
import SocialLinks from './SocialLinks';
import './SiteFooter.css';

const exploreLinks = [
  ['The collection', '/shop'],
  ['New arrivals', '/shop?sort=newest'],
  ['Our story', '/about'],
  ['Contact us', '/contact'],
];

const policyLinks = [
  ['Terms and conditions', '/policies/terms'],
  ['Privacy policy', '/policies/privacy'],
  ['Returns and refunds', '/policies/returns'],
  ['Shipping and delivery', '/policies/shipping'],
];

function FooterLinks({ title, links }) {
  return (
    <nav className="site-footer-links" aria-label={title}>
      <h2>{title}</h2>
      <ul>
        {links.map(([label, to]) => (
          <li key={`${label}-${to}`}>
            <Link to={to}>{label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function ContactItem({ href, icon: Icon, label, children }) {
  const content = (
    <>
      <span className="footer-contact-icon">
        <Icon size={16} strokeWidth={1.6} aria-hidden="true" />
      </span>
      <span className="footer-contact-copy">
        <span>{label}</span>
        <span>{children}</span>
      </span>
    </>
  );

  return href
    ? <a className="footer-contact-item" href={href}>{content}</a>
    : <div className="footer-contact-item">{content}</div>;
}

function PaymentMethods() {
  return (
    <div className="footer-payments" aria-label="Accepted payment methods">
      <span className="footer-payment-label">Secure payments</span>
      <ul>
        <li className="payment-visa" aria-label="Visa">VISA</li>
        <li className="payment-mastercard" aria-label="Mastercard"><span /><span /></li>
        <li className="payment-rupay" aria-label="RuPay">RuPay</li>
        <li className="payment-upi" aria-label="UPI">UPI</li>
      </ul>
    </div>
  );
}

export default function SiteFooter() {
  const settings = useStoreSettings();
  const currentYear = new Date().getFullYear();
  const supportEmail = settings.supportEmail || '';
  const supportPhone = settings.supportPhone || '';
  const whatsappNumber = String(settings.whatsappNumber || '').replace(/[^0-9]/g, '');
  const businessAddress = settings.businessAddress || '';

  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-main">
          <section className="site-footer-brand">
            <Link className="footer-brand-link" to="/" aria-label="Nishree Attire home">
              <ResponsiveImage
                pictureClassName="footer-brand-image"
                className="footer-brand-mark"
                src={logo}
                responsiveKey="/assets/Nishree Attire Navbar Logo.png"
                alt=""
                loading="lazy"
                decoding="async"
                width="84"
                height="68"
                sizes="(max-width: 600px) 59px, 68px"
              />
              <span>
                <span className="footer-brand-name">Nishree Attire</span>
                <span className="footer-brand-tagline">Elegance in every thread</span>
              </span>
            </Link>
            <p>Timeless sarees, thoughtfully chosen for every celebration and the moments in between.</p>
            <SocialLinks settings={settings} className="site-footer-socials" variant="light" />
          </section>

          <FooterLinks title="Explore" links={exploreLinks} />
          <FooterLinks title="Information" links={policyLinks} />

          <section className="site-footer-contact">
            <h2>Get in touch</h2>
            {supportEmail && (
              <ContactItem href={`mailto:${supportEmail}`} icon={Mail} label="Email">
                {supportEmail}
              </ContactItem>
            )}
            {supportPhone && (
              <ContactItem
                href={whatsappNumber ? `tel:+${whatsappNumber}` : `tel:${supportPhone}`}
                icon={Phone}
                label="Call us"
              >
                {supportPhone}
              </ContactItem>
            )}
            {businessAddress && (
              <ContactItem icon={MapPin} label="Visit us">
                {businessAddress}
              </ContactItem>
            )}
          </section>
        </div>

        <div className="site-footer-bottom">
          <PaymentMethods />
          <span className="footer-copyright">© {currentYear} Nishree Attire. All rights reserved.</span>
        </div>
      </div>
    </footer>
  );
}
