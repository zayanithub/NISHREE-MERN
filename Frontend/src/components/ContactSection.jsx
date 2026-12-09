import { useId, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Check, Mail, MapPin, MessageCircle, Phone, LoaderCircle } from 'lucide-react';
import './ContactSection.css';

const channelIcons = {
  email: Mail,
  phone: Phone,
  address: MapPin,
  chat: MessageCircle,
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ContactField({ id, label, error, reduceMotion, children }) {
  return (
    <div className="nishree-contact__field">
      <label htmlFor={id}>{label}</label>
      {children({
        id,
        'aria-invalid': Boolean(error),
        'aria-describedby': error ? `${id}-error` : undefined,
      })}
      <AnimatePresence initial={false}>
        {error && (
          <motion.p
            id={`${id}-error`}
            className="nishree-contact__field-error"
            initial={reduceMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={reduceMotion ? undefined : { opacity: 0, height: 0 }}
            transition={reduceMotion ? { duration: 0 } : undefined}
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

export function ContactSection({
  eyebrow = 'Get in touch',
  title = "We'd love to hear from you",
  description = 'Questions about a saree or an order? Choose a topic and tell us how we can help.',
  channels = [],
  topics = [],
  onSubmit,
  submitLabel = 'Send message',
  successTitle = 'Message sent',
  successText = 'Thanks for reaching out. Our team has received your message.',
  minMessageLength = 10,
  theme,
  className = '',
}) {
  const id = useId();
  const reduceMotion = Boolean(useReducedMotion());
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState(topics[0] ?? '');
  const [message, setMessage] = useState('');
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [done, setDone] = useState(false);

  const errors = {};
  const trimmedName = name.trim();
  const trimmedEmail = email.trim();
  const trimmedMessage = message.trim();

  if (!trimmedName) errors.name = 'Please enter your name.';
  else if (trimmedName.length < 2) errors.name = 'Please enter at least 2 characters.';

  if (!trimmedEmail) errors.email = 'Please enter your email.';
  else if (trimmedEmail.length > 254 || !emailPattern.test(trimmedEmail)) {
    errors.email = 'Enter a valid email address.';
  }

  if (trimmedMessage.length < minMessageLength) {
    errors.message = trimmedMessage
      ? `Please write at least ${minMessageLength} characters.`
      : 'Please write a message.';
  } else if (trimmedMessage.length > 3000) {
    errors.message = 'Please keep your message under 3,000 characters.';
  }

  const visibleError = (field) => (submitted || touched[field] ? errors[field] : undefined);
  const markTouched = (field) => () => setTouched((current) => ({ ...current, [field]: true }));
  const transition = reduceMotion
    ? { duration: 0 }
    : { duration: 0.28, ease: [0.22, 1, 0.36, 1] };

  const submit = async (event) => {
    event.preventDefault();
    setSubmitted(true);
    setFormError('');

    if (Object.keys(errors).length > 0) return;
    if (typeof onSubmit !== 'function') {
      setFormError('Messages cannot be sent right now. Please try again later.');
      return;
    }

    setLoading(true);
    try {
      const result = await onSubmit({
        name: trimmedName,
        email: trimmedEmail,
        topic,
        message: trimmedMessage,
      });

      if (typeof result === 'string') {
        setFormError(result || 'Could not send your message. Please try again.');
      } else {
        setDone(true);
      }
    } catch (error) {
      setFormError(
        typeof error === 'string'
          ? error
          : error instanceof Error && error.message
            ? error.message
          : 'Something went wrong. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setName('');
    setEmail('');
    setTopic(topics[0] ?? '');
    setMessage('');
    setTouched({});
    setSubmitted(false);
    setFormError('');
    setDone(false);
  };

  const sectionClassName = ['nishree-contact', className].filter(Boolean).join(' ');
  const availableChannels = channels.filter((channel) => channel.value);

  return (
    <section
      className={sectionClassName}
      data-theme={theme}
      aria-labelledby={`${id}-title`}
    >
      <div className="nishree-contact__layout">
        <motion.div
          className="nishree-contact__information"
          initial={reduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={transition}
        >
          {eyebrow && <span className="nishree-contact__eyebrow">{eyebrow}</span>}
          <h1 className="nishree-contact__title" id={`${id}-title`}>{title}</h1>
          {description && <p className="nishree-contact__description">{description}</p>}

          {availableChannels.length > 0 && (
            <ul className="nishree-contact__channels" aria-label="Contact options">
              {availableChannels.map((channel) => {
                const Icon = channelIcons[channel.kind] || MapPin;
                const isExternalChat = channel.kind === 'chat' && /^https?:/.test(channel.href || '');
                const content = (
                  <>
                    <span className="nishree-contact__channel-icon">
                      <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
                    </span>
                    <span className="nishree-contact__channel-copy">
                      <span className="nishree-contact__channel-label">{channel.label}</span>
                      <span className="nishree-contact__channel-value">{channel.value}</span>
                    </span>
                    {channel.href && <ArrowRight className="nishree-contact__channel-arrow" size={16} aria-hidden="true" />}
                  </>
                );

                return (
                  <li key={`${channel.kind}-${channel.label}`}>
                    {channel.href ? (
                      <a
                        className="nishree-contact__channel"
                        href={channel.href}
                        target={isExternalChat ? '_blank' : undefined}
                        rel={isExternalChat ? 'noopener noreferrer' : undefined}
                      >
                        {content}
                      </a>
                    ) : (
                      <div className="nishree-contact__channel">{content}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </motion.div>

        <div className="nishree-contact__card">
          <AnimatePresence mode="wait" initial={false}>
            {done ? (
              <motion.div
                key="success"
                className="nishree-contact__success"
                role="status"
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                transition={transition}
              >
                <motion.span
                  className="nishree-contact__success-icon"
                  initial={reduceMotion ? false : { scale: 0.65, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={reduceMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 280, damping: 18, delay: 0.05 }}
                >
                  <Check size={29} strokeWidth={2.2} aria-hidden="true" />
                </motion.span>
                <h2>{successTitle}</h2>
                <p>{successText}</p>
                <button className="nishree-contact__reset" type="button" onClick={reset}>
                  Send another message
                </button>
              </motion.div>
            ) : (
              <motion.form
                key="form"
                className="nishree-contact__form"
                noValidate
                aria-busy={loading}
                onSubmit={submit}
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                transition={transition}
              >
                <header className="nishree-contact__form-heading">
                  <span className="nishree-contact__eyebrow">A note to our team</span>
                  <h2>How can we help?</h2>
                  <p>Your message will go directly to our store support team.</p>
                </header>

                <div className="nishree-contact__fields">
                  <ContactField id={`${id}-name`} label="Name" error={visibleError('name')} reduceMotion={reduceMotion}>
                    {(fieldProps) => (
                      <input
                        {...fieldProps}
                        autoComplete="name"
                        required
                        minLength={2}
                        maxLength={100}
                        placeholder="Your name"
                        value={name}
                        disabled={loading}
                        onChange={(event) => setName(event.target.value)}
                        onBlur={markTouched('name')}
                      />
                    )}
                  </ContactField>
                  <ContactField id={`${id}-email`} label="Email" error={visibleError('email')} reduceMotion={reduceMotion}>
                    {(fieldProps) => (
                      <input
                        {...fieldProps}
                        type="email"
                        autoComplete="email"
                        required
                        maxLength={254}
                        placeholder="you@example.com"
                        value={email}
                        disabled={loading}
                        onChange={(event) => setEmail(event.target.value)}
                        onBlur={markTouched('email')}
                      />
                    )}
                  </ContactField>
                </div>

                {topics.length > 0 && (
                  <fieldset className="nishree-contact__topics" disabled={loading}>
                    <legend>What can we help with?</legend>
                    <div className="nishree-contact__topic-list">
                      {topics.map((option) => (
                        <label className="nishree-contact__topic-option" key={option}>
                          <input
                            type="radio"
                            name={`${id}-topic`}
                            value={option}
                            checked={topic === option}
                            onChange={() => setTopic(option)}
                          />
                          <span>{option}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}

                <ContactField id={`${id}-message`} label="Message" error={visibleError('message')} reduceMotion={reduceMotion}>
                  {(fieldProps) => (
                    <textarea
                      {...fieldProps}
                      rows={5}
                      required
                      maxLength={3000}
                      placeholder="Tell us a little about what you need..."
                      value={message}
                      disabled={loading}
                      onChange={(event) => setMessage(event.target.value)}
                      onBlur={markTouched('message')}
                    />
                  )}
                </ContactField>

                <AnimatePresence initial={false}>
                  {formError && (
                    <motion.p
                      className="nishree-contact__form-error"
                      role="alert"
                      initial={reduceMotion ? false : { opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={reduceMotion ? undefined : { opacity: 0, height: 0 }}
                      transition={reduceMotion ? { duration: 0 } : undefined}
                    >
                      {formError}
                    </motion.p>
                  )}
                </AnimatePresence>

                <button className="nishree-contact__submit" type="submit" disabled={loading}>
                  {loading && <LoaderCircle className="nishree-contact__spinner" size={18} aria-hidden="true" />}
                  <span>{loading ? 'Sending...' : submitLabel}</span>
                  {!loading && <ArrowRight size={17} aria-hidden="true" />}
                </button>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

export default ContactSection;
