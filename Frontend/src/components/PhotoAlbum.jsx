import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import ResponsiveImage from './ResponsiveImage';
import './PhotoAlbum.css';

const PALETTES = {
  dark: {
    background: 'var(--color-secondary)',
    paper: '#151515',
    paperEdge: '#0E0E0E',
    edgeLine: 'rgba(255,255,255,0.07)',
    ink: 'rgba(255,255,255,0.86)',
    inkMuted: 'rgba(255,255,255,0.54)',
    rule: 'rgba(255,255,255,0.12)',
    cover: '#1B1B1B',
    coverInk: 'rgba(255,255,255,0.92)',
    coverRule: 'rgba(255,255,255,0.2)',
    photoBorder: 'rgba(255,255,255,0.08)',
    lineColor: 'rgba(255,255,255,0.3)',
    activeLineColor: '#FFFFFF',
    bookShadow: '0 30px 60px rgba(0,0,0,0.48), 0 8px 18px rgba(0,0,0,0.34)',
    leafShadow: '0 10px 30px rgba(0,0,0,0.32)',
    spine: 'rgba(0,0,0,0.52)',
    shade: '0,0,0',
    lightboxBackground: 'rgba(8,8,8,0.96)',
    controlColor: 'rgba(255,255,255,0.88)',
    emptyText: 'rgba(255,255,255,0.64)',
    emptyBorder: '1px dashed rgba(255,255,255,0.22)',
  },
  light: {
    background: 'var(--color-secondary)',
    paper: '#FCFBF8',
    paperEdge: '#E8E6E0',
    edgeLine: 'rgba(0,0,0,0.08)',
    ink: 'rgba(0,0,0,0.82)',
    inkMuted: 'rgba(0,0,0,0.58)',
    rule: 'rgba(0,0,0,0.1)',
    cover: '#22211F',
    coverInk: 'rgba(255,255,255,0.92)',
    coverRule: 'rgba(255,255,255,0.22)',
    photoBorder: 'rgba(0,0,0,0.08)',
    lineColor: 'rgba(0,0,0,0.28)',
    activeLineColor: '#000000',
    bookShadow: '0 24px 50px rgba(0,0,0,0.14), 0 6px 14px rgba(0,0,0,0.08)',
    leafShadow: '0 10px 26px rgba(0,0,0,0.12)',
    spine: 'rgba(0,0,0,0.18)',
    shade: '0,0,0',
    lightboxBackground: 'rgba(245,245,243,0.97)',
    controlColor: 'rgba(0,0,0,0.82)',
    emptyText: 'rgba(0,0,0,0.62)',
    emptyBorder: '1px dashed rgba(0,0,0,0.22)',
  },
};

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

function buildLeaves(photoCount) {
  const innerPages = [{ kind: 'title' }];
  for (let index = 0; index < photoCount; index += 1) {
    innerPages.push({ kind: 'photo', index, page: index + 1 });
  }
  if (innerPages.length % 2 === 0) innerPages.push({ kind: 'blank' });

  const leaves = [{ front: { kind: 'cover' }, back: innerPages[0] }];
  for (let index = 1; index < innerPages.length; index += 2) {
    leaves.push({ front: innerPages[index], back: innerPages[index + 1] });
  }
  leaves.push({ front: { kind: 'blank' }, back: { kind: 'back' } });
  return leaves;
}

function leafProgress(index, turned) {
  return clamp(turned - index, 0, 1);
}

function leafTransform(progress) {
  return `perspective(2400px) rotateY(${(-180 * progress).toFixed(3)}deg)`;
}

function leafZ(index, progress, count) {
  if (progress > 0 && progress < 1) return 200;
  return progress >= 1 ? 10 + index : 10 + count - index;
}

function bookShift(turned, count, pageWidth) {
  const front = 1 - clamp(turned, 0, 1);
  const back = clamp(turned - (count - 1), 0, 1);
  return (-front + back) * (pageWidth / 2);
}

function edgeShadow(count, direction, palette) {
  const layers = [];
  for (let index = 1; index <= Math.min(count, 5); index += 1) {
    const color = index % 2 ? palette.paperEdge : palette.edgeLine;
    layers.push(`${direction * index * 1.5}px ${index * 0.5}px 0 ${color}`);
  }
  return layers.length ? layers.join(', ') : 'none';
}

function readableFontSize(size, scale) {
  return `${size * Math.min(1 / scale, 2.2)}px`;
}

function setAriaHidden(element, isHidden) {
  if (!element) return;
  const value = String(isHidden);
  if (element.getAttribute('aria-hidden') !== value) {
    element.setAttribute('aria-hidden', value);
  }
}

function getSpreadLabel(index, count) {
  if (index === 0) return 'Front cover';
  if (index === count) return 'Back cover';
  return `Spread ${index} of ${count - 1}`;
}

export function PhotoAlbum({
  photos = [],
  theme = 'dark',
  title = 'Photo album',
  subtitle = 'A visual story',
  coverImage,
  pageWidth = 340,
  pageHeight = 453,
  smoothing = 0.1,
  peekOnHover = true,
  showLines = true,
  enableLightbox = true,
  startOpen = false,
  className = '',
  ...props
}) {
  const palette = PALETTES[theme] ?? PALETTES.dark;
  const safePageWidth = Math.max(1, Number(pageWidth) || 340);
  const safePageHeight = Math.max(1, Number(pageHeight) || 453);
  const normalizedSmoothing = clamp(Number(smoothing) || 0.1, 0.02, 1);
  const leaves = useMemo(() => buildLeaves(photos.length), [photos.length]);
  const count = leaves.length;
  const startAt = startOpen ? 1 : 0;
  const instructionsId = useId();
  const rootRef = useRef(null);
  const bookRef = useRef(null);
  const leafRefs = useRef([]);
  const frontShadeRefs = useRef([]);
  const backShadeRefs = useRef([]);
  const leftStackRef = useRef(null);
  const rightStackRef = useRef(null);
  const turnedRef = useRef(startAt);
  const restRef = useRef(startAt);
  const targetRef = useRef(startAt);
  const rafRef = useRef(null);
  const wakeRef = useRef(() => {});
  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startRest: 0,
    lastX: 0,
    lastT: 0,
    velocity: 0,
    photo: null,
  });
  const scaleRef = useRef(1);
  const [scale, setScale] = useState(1);
  const [spread, setSpread] = useState(startAt);
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const isLightboxOpen = lightboxIndex !== null;
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const lastFocusedRef = useRef(null);
  const optionsRef = useRef({});

  useEffect(() => {
    optionsRef.current = {
      smoothing: normalizedSmoothing,
      peekOnHover,
      enableLightbox,
      pageWidth: safePageWidth,
      count,
      palette,
    };
  }, [normalizedSmoothing, peekOnHover, enableLightbox, safePageWidth, count, palette]);

  useEffect(() => {
    const element = rootRef.current;
    if (!element) return undefined;

    const updateScale = () => {
      const nextScale = clamp(
        (element.clientWidth - 24) / (safePageWidth * 2),
        0.3,
        1,
      );
      if (Math.abs(nextScale - scaleRef.current) > 0.001) {
        scaleRef.current = nextScale;
        setScale(nextScale);
      }
    };

    updateScale();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateScale);
      return () => window.removeEventListener('resize', updateScale);
    }

    const observer = new ResizeObserver(updateScale);
    observer.observe(element);
    return () => observer.disconnect();
  }, [safePageWidth]);

  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduceMotion = motionQuery.matches;

    const paint = (turned) => {
      const { count: leafCount, pageWidth: width, palette: colors } = optionsRef.current;
      const activeTurn = Math.floor(turned);

      leafRefs.current.forEach((element, index) => {
        if (!element) return;
        const progress = leafProgress(index, turned);
        const isCurrentLeaf = index === activeTurn || index === activeTurn - 1;
        element.style.transform = leafTransform(progress);
        element.style.zIndex = String(leafZ(index, progress, leafCount));
        element.inert = !isCurrentLeaf;
        setAriaHidden(element, !isCurrentLeaf);

        const front = frontShadeRefs.current[index];
        const back = backShadeRefs.current[index];
        if (front) front.style.opacity = (progress < 0.5 ? progress * 1.1 : 0).toFixed(3);
        if (back) back.style.opacity = (progress > 0.5 ? (1 - progress) * 1.1 : 0).toFixed(3);

        const lift = progress > 0 && progress < 1 ? colors.leafShadow : 'none';
        if (front?.parentElement) {
          setAriaHidden(front.parentElement, progress >= 0.5);
          front.parentElement.style.visibility = progress < 0.5 ? 'visible' : 'hidden';
          front.parentElement.style.boxShadow = lift;
        }
        if (back?.parentElement) {
          setAriaHidden(back.parentElement, progress < 0.5);
          back.parentElement.style.visibility = progress < 0.5 ? 'hidden' : 'visible';
          back.parentElement.style.boxShadow = lift;
        }
      });

      if (bookRef.current) {
        const shift = bookShift(turned, leafCount, width);
        bookRef.current.style.transform = `scale(${scaleRef.current}) translateX(${shift.toFixed(2)}px)`;
      }

      const onLeft = Math.floor(turned);
      const withBaseShadow = (edges, hasPages) => (
        hasPages ? (edges === 'none' ? colors.bookShadow : `${edges}, ${colors.bookShadow}`) : 'none'
      );
      if (leftStackRef.current) {
        leftStackRef.current.style.boxShadow = withBaseShadow(
          edgeShadow(onLeft - 1, -1, colors),
          turned >= 0.5,
        );
      }
      if (rightStackRef.current) {
        rightStackRef.current.style.boxShadow = withBaseShadow(
          edgeShadow(leafCount - Math.ceil(turned) - 1, 1, colors),
          turned <= leafCount - 0.5,
        );
      }
    };

    const tick = () => {
      const drag = dragRef.current;
      const target = targetRef.current;
      const factor = drag.active && drag.moved
        ? 0.32
        : reduceMotion
          ? 1
          : optionsRef.current.smoothing;
      const difference = target - turnedRef.current;
      turnedRef.current += difference * factor;
      const settled = Math.abs(difference) < 0.0008 && !drag.active;
      if (settled) turnedRef.current = target;
      paint(turnedRef.current);
      rafRef.current = settled ? null : requestAnimationFrame(tick);
    };

    wakeRef.current = () => {
      if (rafRef.current === null) rafRef.current = requestAnimationFrame(tick);
    };

    const onMotionChange = (event) => {
      reduceMotion = event.matches;
      if (reduceMotion) {
        turnedRef.current = targetRef.current;
        paint(turnedRef.current);
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      }
    };

    paint(turnedRef.current);
    motionQuery.addEventListener?.('change', onMotionChange);
    return () => {
      motionQuery.removeEventListener?.('change', onMotionChange);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [count, palette, safePageWidth, scale]);

  const goTo = useCallback((next) => {
    const clamped = clamp(Math.round(next), 0, optionsRef.current.count);
    restRef.current = clamped;
    targetRef.current = clamped;
    setSpread(clamped);
    wakeRef.current();
  }, []);

  useEffect(() => {
    const element = bookRef.current?.parentElement;
    if (!element) return undefined;

    const pageWidthScaled = () => optionsRef.current.pageWidth * scaleRef.current;
    const onPointerDown = (event) => {
      if (event.button !== 0) return;
      const photoElement = event.target instanceof Element
        ? event.target.closest('[data-photo-index]')
        : null;
      dragRef.current = {
        active: true,
        moved: false,
        startX: event.clientX,
        startRest: restRef.current,
        lastX: event.clientX,
        lastT: event.timeStamp,
        velocity: 0,
        photo: photoElement ? Number(photoElement.dataset.photoIndex) : null,
      };
      element.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event) => {
      const drag = dragRef.current;
      if (drag.active) {
        const deltaX = event.clientX - drag.startX;
        if (!drag.moved && Math.abs(deltaX) > 6) {
          drag.moved = true;
          element.style.cursor = 'grabbing';
        }
        if (drag.moved) {
          const elapsed = Math.max(event.timeStamp - drag.lastT, 1);
          drag.velocity = drag.velocity * 0.6
            + ((event.clientX - drag.lastX) / elapsed) * 0.4;
          drag.lastX = event.clientX;
          drag.lastT = event.timeStamp;
          const leafCount = optionsRef.current.count;
          const lowerBound = Math.max(0, drag.startRest - 1);
          const upperBound = Math.min(leafCount, drag.startRest + 1);
          targetRef.current = clamp(
            drag.startRest - deltaX / (pageWidthScaled() * 1.6),
            lowerBound,
            upperBound,
          );
          wakeRef.current();
        }
        return;
      }

      if (event.pointerType !== 'mouse' || !optionsRef.current.peekOnHover) return;
      const book = bookRef.current?.getBoundingClientRect();
      if (!book) return;
      const rest = restRef.current;
      const leafCount = optionsRef.current.count;
      const width = pageWidthScaled();
      const spineX = book.left + width;
      const position = event.clientX - spineX;
      let peek = 0;

      if (rest < leafCount && position > width * 0.84 && position < width) {
        peek = rest === 0 ? 0.035 : 0.06;
      } else if (rest > 0 && position < -width * 0.84 && position > -width) {
        peek = rest === leafCount ? -0.035 : -0.06;
      }

      const nextTarget = rest + peek;
      if (nextTarget !== targetRef.current) {
        targetRef.current = nextTarget;
        wakeRef.current();
      }
    };

    const onPointerUp = (event) => {
      const drag = dragRef.current;
      if (!drag.active) return;
      drag.active = false;
      element.style.cursor = '';

      if (drag.moved) {
        const flick = clamp(-drag.velocity * 0.35, -0.45, 0.45);
        goTo(targetRef.current + flick);
        return;
      }

      if (drag.photo !== null && optionsRef.current.enableLightbox) {
        setLightboxIndex(drag.photo);
        return;
      }

      const book = bookRef.current?.getBoundingClientRect();
      if (!book) return;
      const spineX = book.left + pageWidthScaled();
      goTo(restRef.current + (event.clientX >= spineX ? 1 : -1));
    };

    const onPointerLeave = () => {
      if (dragRef.current.active) return;
      if (targetRef.current !== restRef.current) {
        targetRef.current = restRef.current;
        wakeRef.current();
      }
    };

    element.addEventListener('pointerdown', onPointerDown);
    element.addEventListener('pointermove', onPointerMove);
    element.addEventListener('pointerup', onPointerUp);
    element.addEventListener('pointercancel', onPointerUp);
    element.addEventListener('pointerleave', onPointerLeave);
    return () => {
      element.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerup', onPointerUp);
      element.removeEventListener('pointercancel', onPointerUp);
      element.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [goTo]);

  useEffect(() => {
    if (!isLightboxOpen) {
      lastFocusedRef.current?.focus();
      lastFocusedRef.current = null;
      return undefined;
    }

    lastFocusedRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    closeButtonRef.current?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isLightboxOpen]);

  useEffect(() => {
    if (lightboxIndex === null) return undefined;

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setLightboxIndex(null);
      } else if (event.key === 'ArrowRight') {
        setLightboxIndex((index) => (index === null ? null : (index + 1) % photos.length));
      } else if (event.key === 'ArrowLeft') {
        setLightboxIndex((index) => (
          index === null ? null : (index - 1 + photos.length) % photos.length
        ));
      } else if (event.key === 'Tab') {
        const focusable = Array.from(
          dialogRef.current?.querySelectorAll('button:not(:disabled)') ?? [],
        );
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        } else if (!dialogRef.current?.contains(document.activeElement)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, photos.length]);

  const onKeyDown = (event) => {
    if (lightboxIndex !== null) return;
    if (event.key === 'ArrowRight') goTo(restRef.current + 1);
    else if (event.key === 'ArrowLeft') goTo(restRef.current - 1);
    else if (event.key === 'Home') goTo(0);
    else if (event.key === 'End') goTo(count);
    else return;
    event.preventDefault();
    rootRef.current?.focus();
  };

  const renderSide = (side, align) => {
    const spineGradient = align === 'right'
      ? `linear-gradient(90deg, ${palette.spine} 0%, transparent 10%)`
      : `linear-gradient(270deg, ${palette.spine} 0%, transparent 10%)`;

    if (side.kind === 'cover' || side.kind === 'back') {
      const isFrontCover = side.kind === 'cover';
      const coverSource = coverImage || photos[0]?.src || '';
      return (
        <div
          className={`photo-album__side photo-album__cover photo-album__cover--${align}`}
          style={{ background: palette.cover }}
        >
          <div className="photo-album__linen" aria-hidden="true" />
          <div
            className="photo-album__cover-frame"
            style={{ borderColor: palette.coverRule }}
            aria-hidden="true"
          />
          {isFrontCover ? (
            <div className="photo-album__cover-content">
              <div className="photo-album__cover-window">
                <ResponsiveImage
                  src={coverSource}
                  responsiveKey={coverImage?.responsiveKey || coverSource}
                  alt=""
                  sizes="(max-width: 600px) 24vw, 210px"
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                  draggable={false}
                />
              </div>
              <div className="photo-album__cover-title" style={{ color: palette.coverInk }}>
                {title}
              </div>
              <div
                className="photo-album__cover-subtitle"
                style={{
                  color: palette.coverInk,
                  fontSize: readableFontSize(9.5, scale),
                }}
              >
                {subtitle}
              </div>
            </div>
          ) : (
            <div className="photo-album__back-label" style={{ color: palette.coverInk }}>
              {photos.length} photographs
            </div>
          )}
          <div
            className="photo-album__cover-spine"
            style={{
              background: align === 'right'
                ? 'linear-gradient(90deg, rgba(0,0,0,0.34) 0%, transparent 7%)'
                : 'linear-gradient(270deg, rgba(0,0,0,0.34) 0%, transparent 7%)',
            }}
            aria-hidden="true"
          />
        </div>
      );
    }

    if (side.kind === 'photo') {
      const photo = photos[side.index] ?? {};
      const caption = photo.caption || `Photograph ${side.index + 1}`;
      const photoContent = (
        <>
          <ResponsiveImage
            src={photo.src || ''}
            responsiveKey={photo.responsiveKey || photo.src}
            alt={photo.alt || caption}
            sizes="(max-width: 600px) 36vw, 250px"
            loading="lazy"
            decoding="async"
            draggable={false}
            className="photo-album__photo-image"
          />
          <span className="photo-album__photo-caption" style={{ fontSize: readableFontSize(11.5, scale) }}>
            {caption}
          </span>
        </>
      );

      return (
        <div className="photo-album__side photo-album__paper" style={{ background: palette.paper }}>
          <div className="photo-album__paper-grain" aria-hidden="true" />
          <div className="photo-album__photo-layout">
            {enableLightbox ? (
              <button
                type="button"
                className="photo-album__photo-button"
                data-photo-index={side.index}
                aria-label={`Open photo ${side.index + 1} of ${photos.length}: ${caption}`}
                aria-haspopup="dialog"
                onClick={() => setLightboxIndex(side.index)}
              >
                {photoContent}
              </button>
            ) : (
              <div className="photo-album__photo-button" data-photo-index={side.index}>
                {photoContent}
              </div>
            )}
            <div className="photo-album__photo-meta">
              <span style={{ fontSize: readableFontSize(8.5, scale) }}>
                {photo.date || 'NISHREE'}
              </span>
              <span style={{ fontSize: readableFontSize(8.5, scale) }}>
                {String(side.page).padStart(2, '0')}
              </span>
            </div>
          </div>
          <div
            className="photo-album__spine-shadow"
            style={{ background: spineGradient }}
            aria-hidden="true"
          />
        </div>
      );
    }

    if (side.kind === 'title') {
      return (
        <div className="photo-album__side photo-album__paper" style={{ background: palette.paper }}>
          <div className="photo-album__title-page">
            <div className="photo-album__title-rule" style={{ background: palette.rule }} />
            <div className="photo-album__inside-title" style={{ color: palette.ink }}>{title}</div>
            <div
              className="photo-album__inside-subtitle"
              style={{ color: palette.inkMuted, fontSize: readableFontSize(9.5, scale) }}
            >
              {subtitle}
            </div>
            <div className="photo-album__title-rule" style={{ background: palette.rule }} />
          </div>
          <div
            className="photo-album__spine-shadow"
            style={{ background: spineGradient }}
            aria-hidden="true"
          />
        </div>
      );
    }

    if (side.kind === 'blank') {
      return (
        <div className="photo-album__side photo-album__paper" style={{ background: palette.paper }}>
          <div
            className="photo-album__spine-shadow"
            style={{ background: spineGradient }}
            aria-hidden="true"
          />
        </div>
      );
    }

    return (
      <div
        className={`photo-album__side photo-album__cover photo-album__cover--${align}`}
        style={{ background: palette.cover }}
      >
        <div className="photo-album__linen" aria-hidden="true" />
        <div
          className="photo-album__cover-frame"
          style={{ borderColor: palette.coverRule }}
          aria-hidden="true"
        />
      </div>
    );
  };

  if (photos.length === 0) {
    return (
      <div
        className={`photo-album photo-album--empty ${className}`}
        style={{
          minHeight: 300,
          background: palette.background,
          border: palette.emptyBorder,
          color: palette.emptyText,
        }}
        {...props}
      >
        <span>Add photos to open this album.</span>
      </div>
    );
  }

  const selectedPhoto = lightboxIndex === null ? null : photos[lightboxIndex];
  const stageHeight = safePageHeight * scale;
  const albumStyle = {
    '--album-ink': palette.ink,
    '--album-ink-muted': palette.inkMuted,
    '--album-rule': palette.rule,
    '--album-photo-border': palette.photoBorder,
    '--album-line': palette.lineColor,
    '--album-line-active': palette.activeLineColor,
    minHeight: stageHeight + (showLines ? 96 : 48),
    background: palette.background,
  };

  return (
    <div
      ref={rootRef}
      className={`photo-album ${className}`}
      style={albumStyle}
      tabIndex={0}
      role="region"
      aria-label={`${title} interactive photo album`}
      aria-describedby={instructionsId}
      onKeyDown={onKeyDown}
      {...props}
    >
      <div
        className="photo-album__stage"
        style={{
          width: safePageWidth * 2 * scale,
          height: stageHeight,
          '--album-page-width': `${safePageWidth}px`,
          '--album-page-height': `${safePageHeight}px`,
        }}
      >
        <div
          ref={bookRef}
          className="photo-album__book"
          style={{
            width: safePageWidth * 2,
            height: safePageHeight,
            transform: `scale(${scale}) translateX(${bookShift(startAt, count, safePageWidth)}px)`,
          }}
        >
          <div
            ref={leftStackRef}
            className="photo-album__stack photo-album__stack--left"
            style={{ width: safePageWidth, height: safePageHeight }}
            aria-hidden="true"
          />
          <div
            ref={rightStackRef}
            className="photo-album__stack photo-album__stack--right"
            style={{ width: safePageWidth, height: safePageHeight }}
            aria-hidden="true"
          />
          {leaves.map((leaf, index) => {
            const progress = leafProgress(index, startAt);
            const isCurrentLeaf = index === spread || index === spread - 1;
            return (
              <div
                key={index}
                ref={(element) => { leafRefs.current[index] = element; }}
                className="photo-album__leaf"
                aria-hidden={!isCurrentLeaf}
                inert={!isCurrentLeaf}
                style={{
                  width: safePageWidth,
                  height: safePageHeight,
                  transform: leafTransform(progress),
                  zIndex: leafZ(index, progress, count),
                }}
              >
                <div
                  className="photo-album__face photo-album__face--front"
                  aria-hidden={progress >= 0.5}
                >
                  {renderSide(leaf.front, 'right')}
                  <div
                    ref={(element) => { frontShadeRefs.current[index] = element; }}
                    className="photo-album__shade photo-album__shade--front"
                  />
                </div>
                <div
                  className="photo-album__face photo-album__face--back"
                  aria-hidden={progress < 0.5}
                >
                  {renderSide(leaf.back, 'left')}
                  <div
                    ref={(element) => { backShadeRefs.current[index] = element; }}
                    className="photo-album__shade photo-album__shade--back"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="photo-album__controls">
        <p id={instructionsId} className="photo-album__instructions">
          Drag or tap a page to turn · Use the arrow keys to browse
        </p>
        {showLines && (
          <nav className="photo-album__indicators" aria-label="Choose an album spread">
            {Array.from({ length: count + 1 }, (_, index) => {
              const isActive = spread === index;
              return (
                <button
                  key={index}
                  type="button"
                  className={`photo-album__indicator${isActive ? ' is-active' : ''}`}
                  aria-label={getSpreadLabel(index, count)}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => goTo(index)}
                >
                  <span aria-hidden="true" />
                </button>
              );
            })}
          </nav>
        )}
        <span className="photo-album__status" aria-live="polite" aria-atomic="true">
          {getSpreadLabel(spread, count)}
        </span>
      </div>
      {enableLightbox && selectedPhoto && createPortal(
        <div
          className="photo-album__lightbox"
          style={{
            background: palette.lightboxBackground,
            color: palette.controlColor,
            '--lightbox-background': palette.lightboxBackground,
          }}
          onClick={() => setLightboxIndex(null)}
        >
          <div
            ref={dialogRef}
            className="photo-album__dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Photo preview"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              ref={closeButtonRef}
              type="button"
              className="photo-album__lightbox-control photo-album__lightbox-close"
              aria-label="Close photo preview"
              onClick={() => setLightboxIndex(null)}
            >
              <X aria-hidden="true" />
            </button>
            <button
              type="button"
              className="photo-album__lightbox-control photo-album__lightbox-previous"
              aria-label="Previous photo"
              onClick={() => setLightboxIndex((index) => (
                index === null ? null : (index - 1 + photos.length) % photos.length
              ))}
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <figure className="photo-album__lightbox-figure">
              <ResponsiveImage
                src={selectedPhoto.src || ''}
                responsiveKey={selectedPhoto.responsiveKey || selectedPhoto.src}
                alt={selectedPhoto.alt || selectedPhoto.caption || ''}
                sizes="(max-width: 760px) 92vw, 78vw"
                loading="eager"
                decoding="async"
                className="photo-album__lightbox-image"
              />
              <figcaption className="photo-album__lightbox-caption">
                <span>{selectedPhoto.caption || `Photograph ${lightboxIndex + 1}`}</span>
                <span className="photo-album__lightbox-counter">
                  {String(lightboxIndex + 1).padStart(2, '0')} / {String(photos.length).padStart(2, '0')}
                </span>
              </figcaption>
            </figure>
            <button
              type="button"
              className="photo-album__lightbox-control photo-album__lightbox-next"
              aria-label="Next photo"
              onClick={() => setLightboxIndex((index) => (
                index === null ? null : (index + 1) % photos.length
              ))}
            >
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
