import { Link, useParams } from 'react-router-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  ChevronDown,
  FileText,
  HeartHandshake,
  LockKeyhole,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Printer,
  RotateCcw,
  Sparkles,
  Truck,
} from 'lucide-react';
import { useStoreSettings } from '../settings/useStoreSettings';
import SocialLinks from '../components/SocialLinks';
import aboutShowcaseImage from '../assets/Nishree Creations_ A Luxe Saree Showcase.png';
import { contactApi } from '../api/contactApi';
import { normalizeApiError } from '../api/client';
import ResponsiveImage from '../components/ResponsiveImage';
import { Reveal } from '../components/Reveal';
import './PolicyPages.css';
import './AboutStory.css';
import './ContactPage.css';
import '../account/account-design.css';

const contactSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name.').max(100),
  email: z.string().trim().email('Enter a valid email address.').max(254),
  phone: z.string().trim().max(20, 'Enter a phone number with up to 20 characters.').refine((phone) => !phone || /^\+?[\d()\s.-]{7,20}$/.test(phone), 'Enter a valid phone number.').optional(),
  subject: z.string().trim().min(3, 'Enter a subject.').max(150),
  message: z.string().trim().min(10, 'Please add a little more detail.').max(3000),
});

const policyTitles = {
  terms: 'Terms and conditions',
  privacy: 'Privacy policy',
  returns: 'Return and refund policy',
  shipping: 'Shipping and delivery policy',
};

const policyPresentation = {
  terms: {
    eyebrow: 'A clear way to shop',
    description: 'The details that help make every Nishree Attire purchase feel considered and straightforward.',
    icon: FileText,
  },
  privacy: {
    eyebrow: 'Your privacy, respected',
    description: 'Learn how information is handled when you browse, shop, or get in touch with us.',
    icon: LockKeyhole,
  },
  returns: {
    eyebrow: 'Thoughtful aftercare',
    description: 'Everything you need to know about return requests, refunds, and post-purchase support.',
    icon: RotateCcw,
  },
  shipping: {
    eyebrow: 'From our atelier to your door',
    description: 'A helpful guide to order processing, dispatch, and delivery from Nishree Attire.',
    icon: Truck,
  },
};

const policyEmphasisPattern =
  /(\b(?:important|please note|note|email|phone|address|contact|processing time|estimated delivery)\s*:|\b(?:within\s+\d+\s+days?|5–10 business days|1–3 business days|7 days|48 hours)\b)/gi;
const policyEmphasisMatch = new RegExp(policyEmphasisPattern.source, 'i');

function renderPolicyLine(line) {
  return line.split(policyEmphasisPattern).map((part, index) => {
    if (!part) return null;
    return policyEmphasisMatch.test(part)
      ? <strong key={`${part}-${index}`}>{part}</strong>
      : <span key={`${part}-${index}`}>{part}</span>;
  });
}

function parsePolicyContent(content, policyKey) {
  const blocks = [];
  let paragraph = [];
  let list = [];
  let headingIndex = 0;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const text = paragraph.join(' ').trim();
    blocks.push({ type: 'paragraph', text, isLead: text.endsWith(':') });
    paragraph = [];
  };

  const flushList = () => {
    if (!list.length) return;
    blocks.push({ type: 'list', items: list });
    list = [];
  };

  content.split(/\r?\n/).forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      return;
    }

    const heading = line.match(/^(\d+(?:\.\d+)*)(?:[.)])?\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      const depth = heading[1].split('.').length;
      headingIndex += 1;
      blocks.push({
        type: 'heading',
        id: `${policyKey}-section-${headingIndex}`,
        number: heading[1],
        title: heading[2],
        depth,
      });
      return;
    }

    const bullet = line.match(/^[-•]\s+(.+)$/);
    if (bullet) {
      flushParagraph();
      list.push(bullet[1]);
      return;
    }

    flushList();
    paragraph.push(line);
  });

  flushParagraph();
  flushList();

  return blocks;
}

function PolicyContent({ blocks, contentRef }) {
  return (
    <div className="store-policy-copy" ref={contentRef}>
      {blocks.map((block, index) => {
        if (block.type === 'heading') {
          const Heading = block.depth > 1 ? 'h4' : 'h3';
          return (
            <Heading
              className={`store-policy-section-heading${block.depth > 1 ? ' is-subheading' : ''}`}
              data-policy-section={block.depth === 1 ? 'true' : undefined}
              id={block.id}
              key={block.id}
            >
              <span aria-hidden="true">{block.number}</span>
              <span>{block.title}</span>
            </Heading>
          );
        }

        if (block.type === 'list') {
          return (
            <ul key={`list-${index}`}>
              {block.items.map((item, itemIndex) => (
                <li key={`${itemIndex}-${item}`}>{renderPolicyLine(item)}</li>
              ))}
            </ul>
          );
        }

        return (
          <p className={block.isLead ? 'store-policy-lead' : undefined} key={`paragraph-${index}`}>
            {block.isLead
              ? <strong><em>{renderPolicyLine(block.text)}</em></strong>
              : renderPolicyLine(block.text)}
          </p>
        );
      })}
    </div>
  );
}

function AmbientPage({ eyebrow, children, className = '' }) {
  return (
    <div className={`ambient-page relative isolate overflow-hidden bg-[#F2E8DA] px-4 pb-14 pt-[150px] text-stone-800 sm:px-6 sm:pb-20 sm:pt-[160px] ${className}`}>
      <div className="pointer-events-none absolute inset-0 -z-20 bg-[radial-gradient(circle_at_8%_18%,rgba(59, 36, 24, 0.150),transparent_24%),radial-gradient(circle_at_94%_13%,rgba(242, 232, 218, 0.450),transparent_24%),radial-gradient(circle_at_50%_100%,rgba(59, 36, 24, 0.270),transparent_35%)]" />
      <div className="pointer-events-none absolute -left-24 top-32 -z-10 h-64 w-64 rounded-full bg-[#F2E8DA]/40 blur-3xl motion-safe:animate-pulse" />
      <div className="pointer-events-none absolute -right-28 bottom-6 -z-10 h-72 w-72 rounded-full bg-[#3B2418]/30 blur-3xl motion-safe:animate-pulse [animation-delay:700ms]" />

      <div className="relative mx-auto max-w-5xl">
        {eyebrow && (
          <div className="mb-4 flex items-center gap-2 text-[0.65rem] font-bold uppercase tracking-[0.22em] text-[#3B2418]">
            <Sparkles size={14} aria-hidden="true" />
            {eyebrow}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

function PageHeading({ children, description }) {
  return (
    <>
      <h1 className="max-w-3xl text-4xl font-bold leading-[1.08] tracking-tight text-[#3B2418] sm:text-5xl">
        {children}
      </h1>
      {description && <p className="mt-5 max-w-2xl text-base leading-7 text-stone-600 sm:text-lg">{description}</p>}
    </>
  );
}

const storyPoints = [
  {
    number: '01',
    title: 'Start with the feeling',
    description: 'Maybe it is a celebration, a gift, or simply a colour you love. Explore the collection by the details that speak to you, and let the occasion be yours.',
  },
  {
    number: '02',
    title: 'Know what you are choosing',
    description: 'We aim to make the available fabric, fit, care and product details easy to find—so the little questions do not get in the way of choosing.',
  },
  {
    number: '03',
    title: 'Feel supported after checkout',
    description: 'See order updates in your account, check the delivery estimate shown for your PIN code, or contact the team when you need help.',
  },
];

const brandPromises = [
  {
    icon: BadgeCheck,
    title: 'Quality First',
    description: 'We believe every saree should reflect the beauty of its fabric, weave and finish. Quality remains at the heart of what we offer.',
  },
  {
    icon: Sparkles,
    title: 'Thoughtful Value',
    description: 'We believe beautiful sarees should come with thoughtful pricing, making the experience of choosing something special more accessible.',
  },
  {
    icon: HeartHandshake,
    title: 'Trust & Care',
    description: 'From discovering your saree to receiving support after your purchase, we want every interaction with Nishree to feel clear, reassuring and dependable.',
  },
];

export function AboutPage() {
  return (
    <div className="nishree-story-page">
      <div className="nishree-story-shell">
        <Reveal as="header" className="story-intro" variant="fade" distance={12}>
          <span className="story-eyebrow">A Nishree Attire story</span>
          <h1>Nishree Story</h1>
          <div className="story-ornament" aria-hidden="true"><span /><i /><span /></div>
        </Reveal>

        <Reveal as="figure" className="story-showcase" variant="editorial" distance={18}>
          <ResponsiveImage
            src={aboutShowcaseImage}
            responsiveKey="/assets/Nishree Creations_ A Luxe Saree Showcase.png"
            pictureClassName="story-showcase-picture"
            alt="An elegant Nishree saree showcase, arranged in a warm and thoughtfully curated boutique"
            width="1940"
            height="811"
            sizes="(max-width: 720px) 100vw, min(1240px, 92vw)"
            fetchPriority="high"
            loading="eager"
            decoding="async"
          />
          <figcaption><span>Craft, colour, and a story in every drape</span><span>Nishree Creations</span></figcaption>
        </Reveal>

        <Reveal as="section" className="story-narrative" variant="editorial" distance={20} aria-labelledby="story-narrative-title">
          <span className="story-eyebrow">Where our story begins</span>
          <h2 id="story-narrative-title">A story rooted in quality, value and trust.</h2>
          <div className="story-body">
            <p>Nishree began with a simple belief: beautiful sarees should bring together exceptional <strong>quality</strong> and thoughtful pricing, making elegance more accessible to everyone.</p>
            <p>Built on generations of silk expertise, Nishree is an expression of <strong>heritage</strong>, <strong>trust</strong> and <strong>craftsmanship</strong>.</p>
            <p>Every part of Nishree reflects our commitment to helping you find sarees that make you feel confident, beautiful and completely satisfied.</p>
            <p>Our journey is guided by one simple thought: quality should never feel out of reach, and every saree should be worth choosing.</p>
          </div>
        </Reveal>

        <section className="story-points" aria-labelledby="story-points-title">
          <Reveal as="header" className="story-section-heading" variant="fade" distance={14}>
            <span className="story-eyebrow">The way we see it</span>
            <h2 id="story-points-title">Our point of view</h2>
            <div className="story-ornament" aria-hidden="true"><span /><i /><span /></div>
          </Reveal>
          <div className="story-points-grid">
            {storyPoints.map((point, index) => (
              <Reveal
                as="article"
                className="story-point-card"
                key={point.number}
                variant="editorial"
                distance={16}
                delay={index * 0.1}
              >
                <span className="story-card-number">{point.number}</span>
                <h3>{point.title}</h3>
                <p>{point.description}</p>
                <span className="story-card-rule" aria-hidden="true" />
              </Reveal>
            ))}
          </div>
        </section>

        <section className="story-promise" aria-labelledby="story-promise-title">
          <Reveal as="header" className="story-section-heading story-promise-heading" variant="fade" distance={14}>
            <span className="story-eyebrow">What guides us</span>
            <h2 id="story-promise-title">The Nishree promise</h2>
            <p>Thoughtfully chosen. Beautifully crafted. Made to be treasured.</p>
          </Reveal>
          <div className="story-promise-grid">
            {brandPromises.map(({ icon: Icon, title, description }, index) => (
              <Reveal
                as="article"
                className="story-promise-card"
                key={title}
                variant="editorial"
                distance={16}
                delay={index * 0.1}
              >
                <Icon size={22} strokeWidth={1.5} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{description}</p>
              </Reveal>
            ))}
          </div>
        </section>

        <Reveal as="section" className="story-invitation" variant="editorial" distance={18} aria-labelledby="story-invitation-title">
          <div className="story-invitation-copy">
            <span className="story-eyebrow">Your story starts here</span>
            <h2 id="story-invitation-title">Find a saree that feels like you.</h2>
            <p>Explore the Nishree collection and discover pieces that bring together heritage, colour, craftsmanship and personal style.</p>
          </div>
          <div className="story-invitation-actions">
            <Link className="story-cta-button" to="/shop">
              Explore the Collection <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <Link className="story-cta-button" to="/new-arrivals">
              Discover New Arrivals <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </Reveal>
      </div>
    </div>
  );
}

export function ContactPage() {
  const settings = useStoreSettings();
  const whatsappUrl = settings.whatsappUrl || 'https://wa.me/919344901028/?text=Hi,%20Can%20you%20send%20details%20about%20your%20products';
  const [successMessage, setSuccessMessage] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting }, reset } = useForm({
    resolver: zodResolver(contactSchema),
    defaultValues: { fullName: '', email: '', phone: '', subject: '', message: '' },
  });

  const submit = async (values) => {
    setSuccessMessage('');
    try {
      const result = await contactApi.sendMessage(values);
      setSuccessMessage(result.message);
      reset();
      toast.success('Your message has been sent.');
    } catch (error) {
      toast.error(normalizeApiError(error).message);
    }
  };

  const contactItems = [
    { label: 'Email', value: settings.supportEmail, href: settings.supportEmail ? `mailto:${settings.supportEmail}` : '', icon: Mail },
    { label: 'Phone', value: settings.supportPhone, href: settings.supportPhone ? `tel:${String(settings.supportPhone).replace(/[^\d+]/g, '')}` : '', icon: Phone },
    { label: 'WhatsApp', value: 'Message our team', href: whatsappUrl, icon: MessageCircle, external: true },
    { label: 'Business address', value: settings.businessAddress, icon: MapPin },
  ];

  return (
    <div className="contact-page">
      <div className="contact-page-shell">
        <header className="contact-page-intro">
          <span className="contact-page-kicker">GET IN TOUCH</span>
          <h1>We would love to hear from you</h1>
          <span className="contact-page-divider" aria-hidden="true"><i /></span>
          <p>Questions about a piece or an order? Our team is here to help you find the right answer.</p>
        </header>

        <section className="contact-columns" aria-label="Contact Nishree Attire">
          <aside className="contact-details" aria-labelledby="contact-details-heading">
            <span className="contact-section-kicker">NISHREE ATTIRE</span>
            <h2 id="contact-details-heading">Get In Touch</h2>
            <p className="contact-details-intro">We'd love to hear from you. Our team is always happy to help.</p>
            <div className="contact-detail-list">
              {contactItems.filter(({ value }) => value).map(({ label, value, href, icon: Icon, external }) => {
                const content = (
                  <>
                    <span className="contact-detail-icon"><Icon size={18} aria-hidden="true" /></span>
                    <span className="contact-detail-copy"><small>{label}</small><strong>{value}</strong></span>
                    {href && <ArrowUpRight className="contact-detail-arrow" size={15} aria-hidden="true" />}
                  </>
                );
                return href
                  ? <a key={label} className="contact-detail-item" href={href} target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined}>{content}</a>
                  : <div key={label} className="contact-detail-item">{content}</div>;
              })}
            </div>
          </aside>

          <form className="contact-page-form" onSubmit={handleSubmit(submit)} noValidate aria-busy={isSubmitting}>
            <div className="contact-form-heading">
              <span className="contact-section-kicker">SEND US A NOTE</span>
              <h2>How can we help?</h2>
              <p>Your message will go directly to our store support team.</p>
            </div>
            <div className="contact-form-two-columns">
              <label htmlFor="contact-full-name">Full name<input id="contact-full-name" autoComplete="name" maxLength={100} placeholder="Your name" required aria-invalid={Boolean(errors.fullName)} aria-describedby={errors.fullName ? 'contact-name-error' : undefined} {...register('fullName')} />{errors.fullName && <span className="field-error" id="contact-name-error">{errors.fullName.message}</span>}</label>
              <label htmlFor="contact-email">Email address<input id="contact-email" type="email" autoComplete="email" maxLength={254} placeholder="you@example.com" required aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'contact-email-error' : undefined} {...register('email')} />{errors.email && <span className="field-error" id="contact-email-error">{errors.email.message}</span>}</label>
            </div>
            <div className="contact-form-two-columns">
              <label htmlFor="contact-subject">Subject<input id="contact-subject" maxLength={150} placeholder="What can we help with?" required aria-invalid={Boolean(errors.subject)} aria-describedby={errors.subject ? 'contact-subject-error' : undefined} {...register('subject')} />{errors.subject && <span className="field-error" id="contact-subject-error">{errors.subject.message}</span>}</label>
              <label htmlFor="contact-phone"><span className="contact-field-label">Phone number <small>Optional</small></span><input id="contact-phone" type="tel" autoComplete="tel" maxLength={20} placeholder="Your phone number" aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? 'contact-phone-error' : undefined} {...register('phone')} />{errors.phone && <span className="field-error" id="contact-phone-error">{errors.phone.message}</span>}</label>
            </div>
            <label htmlFor="contact-message">Message<textarea id="contact-message" rows={6} maxLength={3000} placeholder="Share a few details so our team can help." required aria-invalid={Boolean(errors.message)} aria-describedby={errors.message ? 'contact-message-error' : undefined} {...register('message')} />{errors.message && <span className="field-error" id="contact-message-error">{errors.message.message}</span>}</label>
            {successMessage && <p className="contact-success-message" role="status">{successMessage}</p>}
            <button className="contact-submit" type="submit" disabled={isSubmitting}>
              <span>{isSubmitting ? 'Sending your message…' : 'Submit message'}</span>
              {!isSubmitting && <ArrowRight size={17} aria-hidden="true" />}
            </button>
          </form>
        </section>

        <section className="contact-social-section" aria-labelledby="contact-social-heading">
          <span className="contact-section-kicker">STAY CONNECTED</span>
          <h2 id="contact-social-heading">Follow Nishree Creations</h2>
          <span className="contact-page-divider" aria-hidden="true"><i /></span>
          <SocialLinks className="contact-page-social-links" settings={{ ...settings, whatsappUrl }} size="lg" />
        </section>
      </div>
    </div>
  );
}

const faqs = [
  { question: 'How can I ask about a saree?', answer: <>Open its product page for the listed fabric, colour and description. For a product enquiry or confirmation, message us on <Link to="/contact">WhatsApp</Link>.</> },
  { question: 'Which payment methods are available?', answer: <>Available payment options are shown on the website during checkout. <Link to="/policies/terms">Read the terms and conditions.</Link></> },
  { question: 'What is the return or exchange window?', answer: <>Eligible return requests may be made within 7 days of receiving the product. <Link to="/policies/returns">Read the return and refund policy.</Link></> },
  { question: 'What should I do if my product appears damaged?', answer: <>Contact us within 48 hours of delivery with your order details and supporting photographs or videos. See the <Link to="/policies/returns">return and refund policy</Link> for details.</> },
  { question: 'How do refunds work?', answer: <>Eligible refunds are considered after the returned product is inspected and approved. <Link to="/policies/returns">Read the return and refund policy.</Link></> },
  { question: 'When will my order arrive?', answer: <>Orders are generally processed within 1–3 business days and estimated delivery is 5–10 business days after dispatch. <Link to="/policies/shipping">Read the shipping and delivery policy.</Link></> },
  { question: 'How can I follow an order?', answer: <>Sign in and open <Link to="/account/orders">Your orders</Link> to see the current status recorded by the store.</> },
];

export function FAQPage() {
  return (
    <AmbientPage eyebrow="A few helpful answers">
      <PageHeading>Frequently asked questions<span className="text-[#3B2418]">.</span></PageHeading>
      <div className="mt-10 grid gap-3">
        {faqs.map(({ question, answer }) => (
            <details key={question} className="group rounded-2xl border border-[#F2E8DA] bg-white/80 px-5 shadow-[0_10px_30px_rgba(59, 36, 24, 0.060)] transition duration-300 open:border-[#3B2418] open:shadow-[0_16px_36px_rgba(59, 36, 24, 0.120)] sm:px-6">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-base font-semibold text-[#3B2418] marker:content-none">
                {question}
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#F2E8DA] text-[#3B2418] transition duration-300 group-open:rotate-180 group-open:bg-[#3B2418] group-open:text-white"><ChevronDown size={18} aria-hidden="true" /></span>
              </summary>
              <p className="border-t border-[#F2E8DA] pb-5 pt-4 text-sm leading-7 text-stone-600 [&_a]:font-semibold [&_a]:text-[#3B2418] [&_a]:underline [&_a]:decoration-[#3B2418] [&_a]:underline-offset-4">{answer}</p>
            </details>
        ))}
      </div>
    </AmbientPage>
  );
}

export function PoliciesPage() {
  const { section = 'terms' } = useParams();
  const settings = useStoreSettings();
  const sectionAliases = { cod: 'terms', refunds: 'returns', damaged: 'returns' };
  const requestedKey = sectionAliases[section] || section;
  const routePolicyKey = Object.prototype.hasOwnProperty.call(policyTitles, requestedKey)
    ? requestedKey
    : 'terms';
  const publishedPolicies = Object.entries(policyTitles).filter(([key]) => {
    const policy = settings.policies?.[key];
    return policy?.isPublished && typeof policy.content === 'string' && policy.content.trim();
  });
  const selectedKey = publishedPolicies.some(([key]) => key === routePolicyKey)
    ? routePolicyKey
    : publishedPolicies[0]?.[0] || routePolicyKey;
  const selected = {
    title: policyTitles[selectedKey],
    content: settings.policies?.[selectedKey]?.content || '',
    updatedAt: settings.policies?.[selectedKey]?.updatedAt || null,
  };
  const presentation = policyPresentation[selectedKey] || policyPresentation.terms;
  const PolicyIcon = presentation.icon;
  const selectedIndex = Object.keys(policyTitles).indexOf(selectedKey);
  const policyBlocks = useMemo(
    () => parsePolicyContent(selected.content, selectedKey),
    [selected.content, selectedKey],
  );
  const policySections = policyBlocks.filter((block) => block.type === 'heading' && block.depth === 1);
  const [activeSection, setActiveSection] = useState('');
  const policyContentRef = useRef(null);
  const phoneHref = settings.supportPhone?.replace(/[^\d+]/g, '');
  const updatedDate = selected.updatedAt && Number.isFinite(Date.parse(selected.updatedAt))
    ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
      .format(new Date(selected.updatedAt))
    : null;

  useEffect(() => {
    const headings = policyContentRef.current?.querySelectorAll('[data-policy-section="true"]');
    if (!headings?.length) {
      setActiveSection('');
      return undefined;
    }

    setActiveSection(headings[0].id);
    if (!('IntersectionObserver' in window)) return undefined;

    const observer = new IntersectionObserver((entries) => {
      const visibleHeadings = entries
        .filter((entry) => entry.isIntersecting)
        .sort((left, right) => left.boundingClientRect.top - right.boundingClientRect.top);
      if (visibleHeadings[0]) setActiveSection(visibleHeadings[0].target.id);
    }, { rootMargin: '-18% 0px -70% 0px', threshold: 0 });

    headings.forEach((heading) => observer.observe(heading));
    return () => observer.disconnect();
  }, [policyBlocks]);

  if (!settings.storeSettingsLoaded) {
    return (
      <AmbientPage eyebrow="" className="store-policies-page">
        <div className="store-policy-shell">
          <div className="store-policy-loading" role="status" aria-live="polite">
            <span className="store-policy-loading-mark" aria-hidden="true" />
            <p>Loading the latest policy information…</p>
          </div>
        </div>
      </AmbientPage>
    );
  }

  return (
    <AmbientPage eyebrow="" className="store-policies-page">
      <div className="store-policy-shell">
        <Reveal as="header" className="store-policy-hero" variant="editorial" distance={12} duration={0.6}>
          <div className="store-policy-hero-meta">
            <span className="store-policy-hero-brand"><Sparkles size={14} aria-hidden="true" /> NISHREE ATTIRE <i /> CUSTOMER CARE</span>
            <span className={`store-policy-published${settings.policies?.[selectedKey]?.isPublished ? ' is-published' : ''}`}>
              <BadgeCheck size={14} aria-hidden="true" />
              {settings.policies?.[selectedKey]?.isPublished ? 'Published policy' : 'Policy information'}
            </span>
          </div>
          <p className="store-policy-hero-overline">The details, made clear</p>
          <p className="store-policy-hero-kicker">{presentation.eyebrow}</p>
          <h1>{selected.title}<span aria-hidden="true">.</span></h1>
          <p className="store-policy-hero-description">{presentation.description}</p>
          <div className="store-policy-hero-footnote">
            <span><PolicyIcon size={15} aria-hidden="true" /> Policy {String(selectedIndex + 1).padStart(2, '0')} of {String(Object.keys(policyTitles).length).padStart(2, '0')}</span>
            {updatedDate && <time dateTime={selected.updatedAt}>Last updated {updatedDate}</time>}
          </div>
        </Reveal>

        <div className="store-policies-layout">
          <article className="store-policy-sheet" aria-labelledby="store-policy-document-title">
            <header className="store-policy-sheet-header">
              <span className="store-policy-category"><PolicyIcon size={16} aria-hidden="true" /> Policy document</span>
              <button type="button" className="store-policy-print" onClick={() => window.print()}>
                <Printer size={15} aria-hidden="true" /> Print policy
              </button>
            </header>
            <div className="store-policy-sheet-body">
              <div className="store-policy-document-heading">
                <span className="store-policy-document-index">{String(selectedIndex + 1).padStart(2, '0')}</span>
                <div>
                  <span className="store-policy-document-label">{presentation.eyebrow}</span>
                  <h2 id="store-policy-document-title">{selected.title}</h2>
                </div>
              </div>

              {policySections.length > 1 && (
                <details className="store-policy-toc">
                  <summary>
                    <span>On this page</span>
                    <span>{policySections.length} sections <ChevronDown size={15} aria-hidden="true" /></span>
                  </summary>
                  <nav aria-label={`${selected.title} sections`}>
                    <ol>
                      {policySections.map((item) => (
                        <li key={item.id}>
                          <a
                            href={`#${item.id}`}
                            aria-current={activeSection === item.id ? 'location' : undefined}
                            className={activeSection === item.id ? 'is-active' : ''}
                            onClick={() => setActiveSection(item.id)}
                          >
                            <span>{item.number}</span>{item.title}
                          </a>
                        </li>
                      ))}
                    </ol>
                  </nav>
                </details>
              )}

              {policyBlocks.length ? (
                <PolicyContent blocks={policyBlocks} contentRef={policyContentRef} />
              ) : (
                <p className="store-policy-empty-document" role={settings.storeSettingsError ? 'alert' : 'status'}>
                  {settings.storeSettingsError
                    ? 'We could not load the current policy text. Please contact us for the latest information.'
                    : 'There is no published text for this policy yet.'}
                </p>
              )}
            </div>
            <footer className="store-policy-sheet-footer">
              <span><HeartHandshake size={16} aria-hidden="true" /> Need a little help?</span>
              <Link to="/contact">Talk to our team <ArrowRight size={14} aria-hidden="true" /></Link>
            </footer>
          </article>
        </div>

        <aside className="store-policy-contact" aria-labelledby="store-policy-contact-title">
          <div className="store-policy-contact-copy">
            <span className="store-policy-contact-eyebrow">PERSONAL SUPPORT</span>
            <h2 id="store-policy-contact-title">A question? We’re here.</h2>
            <p>Our team can help clarify anything in this policy before or after your order.</p>
          </div>
          <div className="store-policy-contact-links">
            {settings.supportPhone && phoneHref && (
              <a href={`tel:${phoneHref}`}><Phone size={16} aria-hidden="true" /> {settings.supportPhone}</a>
            )}
            {settings.supportEmail && (
              <a href={`mailto:${settings.supportEmail}`}><Mail size={16} aria-hidden="true" /> {settings.supportEmail}</a>
            )}
            {settings.whatsappUrl && (
              <a href={settings.whatsappUrl} target="_blank" rel="noopener noreferrer">
                <MessageCircle size={16} aria-hidden="true" /> WhatsApp
              </a>
            )}
          </div>
        </aside>
      </div>
    </AmbientPage>
  );
}
