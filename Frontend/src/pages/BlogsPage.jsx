import { useEffect, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, CalendarDays, Clock3, Search } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { Link, useSearchParams } from 'react-router-dom';
import { blogApi } from '../api/blogApi';
import ResponsiveImage from '../components/ResponsiveImage';
import { formatDate } from '../utils/format';
import { useSavedBlogPosts, readingTime } from '../utils/blogExperience';
import { useSeoMeta } from '../utils/seo';
import './BlogsPage.css';

function SearchForm({ initialValue, onSearch }) {
  const [value, setValue] = useState(initialValue);
  return (
    <form className="journal-search" role="search" onSubmit={(event) => { event.preventDefault(); onSearch(value.trim()); }}>
      <Search size={16} aria-hidden="true" />
      <label className="sr-only" htmlFor="journal-search-input">Search stories</label>
      <input id="journal-search-input" type="search" value={value} onChange={(event) => setValue(event.target.value)} placeholder="Search stories, ideas and collections" />
      {value && <button type="button" className="journal-search-clear" onClick={() => { setValue(''); onSearch(''); }}>Clear</button>}
      <button type="submit" className="journal-search-submit" aria-label="Search stories"><ArrowRight size={16} aria-hidden="true" /></button>
    </form>
  );
}

function SaveButton({ post, saved, onToggle, compact = false }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.button
      className={`journal-save${compact ? ' is-compact' : ''}${saved ? ' is-saved' : ''}`}
      type="button"
      onClick={() => onToggle(post)}
      aria-pressed={saved}
      aria-label={`${saved ? 'Remove' : 'Save'} ${post.title}${saved ? ' from' : ' to'} saved stories`}
      whileTap={reduceMotion ? undefined : { scale: 0.94 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
    >
      <Bookmark size={15} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
      {!compact && <span>{saved ? 'Saved' : 'Save story'}</span>}
    </motion.button>
  );
}

function StoryCard({ post, index, saved, onToggle, reduceMotion }) {
  const readMinutes = post.readingMinutes || readingTime(post.contentBlocks);
  return (
    <motion.article
      className="journal-card journal-image-box"
      initial={reduceMotion ? false : { opacity: 0, y: 18 }}
      whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
      whileHover={reduceMotion ? undefined : { y: -4 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.4, delay: (index % 3) * 0.055, ease: 'easeOut' }}
    >
      <Link
        to={`/blogs/${post.slug}`}
        className="journal-card-image journal-image-box-link"
        aria-label={`${post.mediaType === 'video' ? 'Read video story' : 'Read story'}: ${post.title}`}
      >
        <ResponsiveImage
          src={post.heroImage}
          alt={post.heroImageAlt || post.title}
          loading="lazy"
          decoding="async"
          width="1080"
          height="1350"
          sizes="(max-width: 380px) calc(100vw - 30px), (max-width: 560px) calc(100vw - 36px), (max-width: 760px) calc((100vw - 50px) / 2), (max-width: 980px) calc((100vw - 74px) / 2), (min-width: 1280px) 402px, 30vw"
        />
        <span className="journal-image-box-shade" aria-hidden="true" />
        <span className={`journal-type-chip is-${post.contentType}`}>{post.category}</span>
        {post.mediaType === 'video' && <span className="journal-play-mark" aria-hidden="true"><span /></span>}
        <div className="journal-image-box-copy">
          <span className="journal-image-box-meta">
            <time dateTime={post.publishAt}>{formatDate(post.publishAt)}</time>
            <span><Clock3 size={12} aria-hidden="true" /> {readMinutes} min read</span>
          </span>
          <h3>{post.title}</h3>
          {post.excerpt && <span className="journal-image-box-description">{post.excerpt}</span>}
          <span className="journal-image-box-read">
            Read story
            <span><ArrowRight size={14} aria-hidden="true" /></span>
          </span>
        </div>
      </Link>
      <SaveButton post={post} saved={saved} onToggle={onToggle} compact />
    </motion.article>
  );
}

function StoryGrid({ posts, savedPosts, onToggle, reduceMotion, className = '' }) {
  return <div className={`journal-card-grid ${className}`}>{posts.map((post, index) => <StoryCard key={post._id || post.slug} post={post} index={index} saved={savedPosts.includes(post.slug)} onToggle={onToggle} reduceMotion={reduceMotion} />)}</div>;
}

function FeaturedStory({ post, supportingPosts, savedPosts, onToggle, reduceMotion }) {
  if (!post) return null;
  const readMinutes = post.readingMinutes || readingTime(post.contentBlocks);

  return (
    <section className={`journal-featured${supportingPosts.length ? ' has-feature-picks' : ''}`} aria-label="Featured stories">
      <motion.article
        className="journal-feature-main"
        initial={reduceMotion ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.52, ease: 'easeOut' }}
      >
        <Link to={`/blogs/${post.slug}`} className="journal-feature-image" aria-label={`Read ${post.title}`}>
          <ResponsiveImage
            src={post.heroImage}
            alt={post.heroImageAlt || post.title}
            loading="eager"
            fetchPriority="high"
            decoding="async"
            width="1440"
            height="1080"
            sizes="(max-width: 760px) calc(100vw - 36px), (max-width: 1100px) 48vw, 680px"
          />
          <span className="journal-feature-image-tag">EDITOR&apos;S PICK</span>
        </Link>
        <div className="journal-feature-copy">
          <div className="journal-feature-meta"><span>{post.category}</span><i aria-hidden="true" /><time dateTime={post.publishAt}>{formatDate(post.publishAt)}</time></div>
          <Link to={`/blogs/${post.slug}`} className="journal-feature-title"><h2>{post.title}</h2></Link>
          <p>{post.excerpt}</p>
          <div className="journal-feature-bottom">
            <Link to={`/blogs/${post.slug}`} className="journal-feature-read">Read the story <span>{readMinutes} min read</span><ArrowUpRight size={17} aria-hidden="true" /></Link>
            <SaveButton post={post} saved={savedPosts.includes(post.slug)} onToggle={onToggle} />
          </div>
        </div>
      </motion.article>
      {supportingPosts.length > 0 && (
        <aside className="journal-feature-picks" aria-label="More editor picks">
          <div className="journal-picks-heading"><h3>A few good reads</h3><span>0{supportingPosts.length}</span></div>
          {supportingPosts.map((story, index) => (
            <Link to={`/blogs/${story.slug}`} className="journal-pick" key={story.slug}>
              <span className="journal-pick-number">0{index + 2}</span>
              <span className="journal-pick-copy"><span>{story.category}</span><strong>{story.title}</strong></span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          ))}
        </aside>
      )}
    </section>
  );
}

function JournalSkeleton() {
  return <div className="journal-card-grid" aria-label="Loading journal posts">{Array.from({ length: 6 }, (_, index) => <div className="journal-skeleton" key={index}><span /><i /><i /></div>)}</div>;
}

export default function BlogsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState(null);
  const [loadedKey, setLoadedKey] = useState('');
  const [error, setError] = useState('');
  const [savedPosts, toggleSavedPost] = useSavedBlogPosts();
  const reduceMotion = useReducedMotion();
  const category = searchParams.get('category') || 'all';
  const search = searchParams.get('q') || '';
  const sort = searchParams.get('sort') || 'latest';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const requestKey = JSON.stringify({ category, search, sort, page, retry });
  const isLoading = loadedKey !== requestKey;

  useEffect(() => {
    const controller = new AbortController();
    blogApi.posts({ category, search, sort, page, limit: 9 }, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        setResult(response);
        setError('');
        setLoadedKey(requestKey);
      })
      .catch((requestError) => {
        if (controller.signal.aborted || requestError.name === 'CanceledError' || requestError.name === 'AbortError') return;
        setError(requestError.response?.data?.message || 'The journal could not be reached. Please try again.');
        setLoadedKey(requestKey);
      });
    return () => controller.abort();
  }, [category, page, requestKey, retry, search, sort]);

  useSeoMeta({
    title: 'Saree Stories, Guides & Journal | Nishree Attire',
    description: 'Read the Nishree Attire journal for saree guides, styling ideas, stories of craft and inspiration for special occasions.',
    path: '/blogs',
    robots: searchParams.toString() ? 'noindex,follow' : 'index,follow',
  });

  const updateQuery = (changes) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, value]) => {
      if (value && value !== 'all') next.set(key, String(value));
      else next.delete(key);
    });
    next.delete('page');
    setSearchParams(next);
  };
  const toggleSaved = (post) => toggleSavedPost(post.slug);
  const posts = result?.posts || [];
  const isDefaultView = !search && category === 'all' && page === 1;
  const hiddenLandingSlugs = new Set((result?.featured || []).map((post) => post.slug));
  if (isDefaultView && !result?.featured?.length && posts[0]) hiddenLandingSlugs.add(posts[0].slug);
  const listPosts = posts.filter((post) => !hiddenLandingSlugs.has(post.slug));
  const featuredPosts = isDefaultView ? (result?.featured?.length ? result.featured : posts.slice(0, 1)) : [];
  const visibleStoryCount = isDefaultView ? listPosts.length : result?.pagination?.total ?? 0;
  const saveStory = (post) => void toggleSaved(post);

  return (
    <div className="journal-page">
      <div className="journal-container">
        <motion.header
          className="journal-masthead"
          initial={reduceMotion ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="journal-masthead-copy">
            <h1>A softer kind of story.</h1>
            <div className="journal-masthead-intro">
              <p>Notes on the art of dressing, the hands behind the craft, and the moments worth remembering.</p>
              <a className="journal-masthead-cta" href="#journal-explore">
                Explore the journal <ArrowDown size={15} aria-hidden="true" />
              </a>
            </div>
          </div>
        </motion.header>
        {!isLoading && !error && featuredPosts.length > 0 && (
          <FeaturedStory
            post={featuredPosts[0]}
            supportingPosts={featuredPosts.slice(1, 3)}
            savedPosts={savedPosts}
            onToggle={saveStory}
            reduceMotion={reduceMotion}
          />
        )}
      </div>

      <section className="journal-discovery" id="journal-explore">
        <div className="journal-container">
          <header className="journal-discovery-heading">
            <div><h2>{search ? 'Your search.' : category === 'all' ? <>Find your next <em>read.</em></> : <>Stories about <em>{category}.</em></>}</h2></div>
            <span>{visibleStoryCount} STORIES IN THIS VIEW</span>
          </header>
          <div className="journal-tools">
            <nav className="journal-category-nav" aria-label="Filter journal by category">
              <button type="button" className={category === 'all' ? 'is-active' : ''} aria-pressed={category === 'all'} onClick={() => updateQuery({ category: 'all' })}>Everything</button>
              {(result?.categories || []).map((name) => <button type="button" key={name} className={category === name ? 'is-active' : ''} aria-pressed={category === name} onClick={() => updateQuery({ category: name })}>{name}</button>)}
            </nav>
            <div className="journal-search-sort"><SearchForm key={search} initialValue={search} onSearch={(value) => updateQuery({ q: value })} /><label className="journal-sort">Sort <select value={sort} onChange={(event) => updateQuery({ sort: event.target.value })}><option value="latest">Latest</option><option value="popular">Popular</option><option value="featured">Featured</option></select></label></div>
          </div>

          {!search && category === 'all' && result?.campaigns?.length > 0 && (
            <section className="journal-content-band journal-campaign-band" aria-labelledby="journal-campaign-heading">
              <div className="journal-band-heading"><div><h2 id="journal-campaign-heading">In this <em>moment.</em></h2></div><span>CAMPAIGNS & COLLECTION NOTES</span></div>
              <StoryGrid posts={result.campaigns} savedPosts={savedPosts} onToggle={saveStory} reduceMotion={reduceMotion} />
            </section>
          )}

          {!search && category === 'all' && result?.productHighlights?.length > 0 && (
            <section className="journal-content-band journal-product-band" aria-labelledby="journal-product-heading">
              <div className="journal-band-heading"><div><h2 id="journal-product-heading">Details worth <em>discovering.</em></h2></div><span>PRODUCT NOTES & NEW EDITS</span></div>
              <StoryGrid posts={result.productHighlights} savedPosts={savedPosts} onToggle={saveStory} reduceMotion={reduceMotion} />
            </section>
          )}

          {!search && category === 'all' && result?.upcomingEvents?.length > 0 && (
            <section className="journal-events" aria-labelledby="journal-events-heading">
              <div className="journal-mini-heading"><h2 id="journal-events-heading">On the horizon</h2><span>UPCOMING MOMENTS</span></div>
              <div className="journal-event-grid">{result.upcomingEvents.map((event) => <Link className="journal-event-card" to={`/blogs/${event.slug}`} key={event.slug}><span className="journal-event-date"><CalendarDays size={16} aria-hidden="true" />{formatDate(event.eventDate)}</span><strong>{event.title}</strong><span>{event.eventLocation || event.excerpt}</span><ArrowUpRight size={16} aria-hidden="true" /></Link>)}</div>
            </section>
          )}

          <section className="journal-latest" aria-labelledby="journal-latest-heading">
            <div className="journal-list-heading"><div><h2 id="journal-latest-heading">{search ? `Stories for “${search}”` : category === 'all' ? 'The latest stories' : `Explore ${category}`}</h2></div><span>{visibleStoryCount} STORIES</span></div>
            {isLoading ? <JournalSkeleton /> : error ? (
              <div className="journal-state journal-error" role="alert"><h3>The journal is taking a breather.</h3><p>{error}</p><button className="button button-outline" type="button" onClick={() => setRetry((value) => value + 1)}>Try again</button></div>
            ) : listPosts.length ? (
              <>
                <StoryGrid posts={listPosts} savedPosts={savedPosts} onToggle={saveStory} reduceMotion={reduceMotion} />
                {result.pagination.totalPages > 1 && <nav className="journal-pagination" aria-label="Journal pages"><button type="button" className="button button-quiet" onClick={() => setSearchParams((current) => { const next = new URLSearchParams(current); if (page <= 2) next.delete('page'); else next.set('page', String(page - 1)); return next; })} disabled={page <= 1}><ArrowLeft size={15} /> Previous</button><span>Page {result.pagination.page} of {result.pagination.totalPages}</span><button type="button" className="button button-quiet" onClick={() => setSearchParams((current) => { const next = new URLSearchParams(current); next.set('page', String(page + 1)); return next; })} disabled={page >= result.pagination.totalPages}>Next <ArrowRight size={15} /></button></nav>}
              </>
            ) : <div className="journal-state"><h3>No stories in this edit just yet.</h3><p>Try a different search or category. We’re always gathering something new.</p><button type="button" className="button button-outline" onClick={() => setSearchParams({})}>Explore all stories</button></div>}
          </section>

        </div>
      </section>
    </div>
  );
}
