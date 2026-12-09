import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { animate, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import ProductCard from './ProductCard';
import { useCart } from '../cart/useCart';
import { EmptyState, ErrorState } from './States';

export default function ProductSection({ title, kicker, tabs = [], link, linkText = 'View the collection' }) {
  const componentId = useId().replace(/:/g, '');
  const reduceMotion = Boolean(useReducedMotion());
  const { itemCount } = useCart();
  const [activeTabId, setActiveTabId] = useState(tabs[0]?.id || '');
  const [progress, setProgress] = useState({ start: 0, size: 1, atStart: true, atEnd: true });
  const rowRef = useRef(null);
  const scrollAnimation = useRef(null);
  const visibleTabs = tabs.filter((tab, index) => (
    index === 0 || tab.loading || tab.error || tab.products?.length > 0
  ));
  const activeTab = visibleTabs.find((tab) => tab.id === activeTabId) || visibleTabs[0];
  const products = activeTab?.products || [];
  const panelId = `${componentId}-panel`;

  const measure = useCallback(() => {
    const row = rowRef.current;
    if (!row) return;
    const maxScroll = row.scrollWidth - row.clientWidth;
    setProgress({
      start: maxScroll > 0 ? row.scrollLeft / row.scrollWidth : 0,
      size: row.scrollWidth ? row.clientWidth / row.scrollWidth : 1,
      atStart: row.scrollLeft <= 2,
      atEnd: row.scrollLeft >= maxScroll - 2,
    });
  }, []);

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return undefined;
    row.scrollLeft = 0;
    const frame = window.requestAnimationFrame(measure);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(row);
    window.addEventListener('resize', measure);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [activeTab?.id, products.length, measure]);

  useEffect(() => () => scrollAnimation.current?.stop(), []);

  const scroll = (direction) => {
    const row = rowRef.current;
    if (!row) return;
    const card = row.querySelector('li');
    const step = card ? card.getBoundingClientRect().width + 16 : row.clientWidth * 0.8;
    const pageSize = row.clientWidth >= 900 ? 2 : 1;
    const target = Math.max(0, Math.min(row.scrollWidth - row.clientWidth, row.scrollLeft + direction * step * pageSize));
    scrollAnimation.current?.stop();
    if (reduceMotion) {
      row.scrollLeft = target;
      return;
    }
    scrollAnimation.current = animate(row.scrollLeft, target, {
      duration: 0.48,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (value) => { row.scrollLeft = value; },
    });
  };

  const moveTab = (event, index) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const nextIndex = (index + (event.key === 'ArrowRight' ? 1 : -1) + visibleTabs.length) % visibleTabs.length;
    setActiveTabId(visibleTabs[nextIndex].id);
    setProgress({ start: 0, size: 1, atStart: true, atEnd: true });
    event.currentTarget.parentElement?.querySelectorAll('[role="tab"]')[nextIndex]?.focus();
  };

  if (!activeTab) return null;

  return (
    <section className="section-shell product-section related-products" aria-labelledby={`${componentId}-title`}>
      <header className="related-products__header">
        <div className="related-products__heading">
          {kicker && <span className="eyebrow">{kicker}</span>}
          <h2 id={`${componentId}-title`}>{title}</h2>
          <div className="related-products__tabs" role="tablist" aria-label="Recommended products">
            {visibleTabs.map((tab, index) => {
              const selected = tab.id === activeTab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`${componentId}-tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={panelId}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => {
                    setActiveTabId(tab.id);
                    setProgress({ start: 0, size: 1, atStart: true, atEnd: true });
                  }}
                  onKeyDown={(event) => moveTab(event, index)}
                >
                  {selected && <motion.span className="related-products__tab-indicator" layoutId={`${componentId}-tab-indicator`} transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 38 }} />}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="related-products__controls">
          <span className="related-products__bag-count" aria-live="polite">
            <motion.span key={itemCount} initial={reduceMotion ? false : { scale: 1.35 }} animate={{ scale: 1 }} transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 18 }}>
              {itemCount}
            </motion.span>
            <span>in your bag</span>
          </span>
          <div className="related-products__arrows" role="group" aria-label="Carousel controls">
            <button type="button" onClick={() => scroll(-1)} disabled={activeTab.loading || Boolean(activeTab.error) || progress.atStart} aria-label="Previous products">
              <ArrowLeft size={17} aria-hidden="true" />
            </button>
            <button type="button" onClick={() => scroll(1)} disabled={activeTab.loading || Boolean(activeTab.error) || progress.atEnd} aria-label="Next products">
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </div>
          {link && <Link className="related-products__view-link" to={link}>{linkText}<ArrowRight size={14} aria-hidden="true" /></Link>}
        </div>
      </header>

      <div id={panelId} role="tabpanel" aria-labelledby={`${componentId}-tab-${activeTab.id}`} aria-busy={Boolean(activeTab.loading)}>
        {activeTab.loading ? (
          <ul className="related-products__row related-products__skeletons" aria-label="Loading recommended sarees">
            {Array.from({ length: 4 }, (_, index) => <li className="related-products__skeleton" key={index}><span /><i /><i /></li>)}
          </ul>
        ) : activeTab.error ? (
          <div className="related-products__message"><ErrorState message={activeTab.error} onRetry={activeTab.onRetry} /></div>
        ) : products.length ? (
          <ul
            ref={rowRef}
            className="related-products__row"
            onScroll={measure}
            aria-label={activeTab.label}
          >
            {products.map((product, index) => (
              <motion.li
                key={`${activeTab.id}-${product._id}`}
                className="related-products__item"
                initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.32, delay: reduceMotion ? 0 : index * 0.045, ease: [0.22, 1, 0.36, 1] }}
              >
                <ProductCard product={product} index={index} quickAdd />
              </motion.li>
            ))}
          </ul>
        ) : (
          <div className="related-products__message">
            <EmptyState title="A new edit is on its way.">
              <span>There are no pieces to recommend here just yet.</span>
            </EmptyState>
          </div>
        )}
      </div>

      <div className="related-products__progress" aria-hidden="true">
        <motion.span
          animate={{ width: `${progress.size * 100}%`, marginLeft: `${progress.start * 100}%` }}
          transition={{ duration: reduceMotion ? 0 : 0.12 }}
        />
      </div>
    </section>
  );
}
