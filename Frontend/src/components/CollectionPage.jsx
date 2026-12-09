import { Link } from 'react-router-dom';
import CategoryCard from './CategoryCard';
import ResponsiveImage from './ResponsiveImage';
import './CollectionExperience.css';

function CollectionBreadcrumb({ collection }) {
  return (
    <nav className="collection-breadcrumbs" aria-label="Breadcrumb">
      <Link to="/">Home</Link>
      <span aria-hidden="true">/</span>
      {collection.parent && <>
        <Link to={`/collections/${collection.parent.slug}`}>{collection.parent.name}</Link>
        <span aria-hidden="true">/</span>
      </>}
      <span aria-current="page">{collection.name}</span>
    </nav>
  );
}

function SubcategoryGrid({ categories }) {
  if (!categories?.length) return null;

  return (
    <section className="collection-subcategories" aria-labelledby="collection-subcategories-title">
      <div className="collection-section-heading">
        <span className="eyebrow">Explore the collection</span>
        <h2 id="collection-subcategories-title">Find your kind of weave</h2>
      </div>
      <div className="collection-category-grid">
        {categories.map((category) => (
          <CategoryCard
            key={category.slug}
            variant="collection"
            category={category}
            to={`/collections/${category.slug}`}
            image={category.image}
            sizes="(max-width: 600px) 48vw, (max-width: 960px) 32vw, 24vw"
          />
        ))}
      </div>
    </section>
  );
}

export default function CollectionPage({ collection }) {
  if (!collection) return null;

  return (
    <div className="collection-page-intro">
      <CollectionBreadcrumb collection={collection} />
      <section className="collection-banner" aria-labelledby="collection-title">
        {collection.bannerImage && <ResponsiveImage
          className="collection-banner-image"
          src={collection.bannerImage}
          alt=""
          fetchPriority="high"
          loading="eager"
          decoding="async"
          width="1800"
          height="900"
          sizes="100vw"
        />}
        <div className="collection-banner-shade" />
        <div className="collection-banner-copy">
          <span className="eyebrow">Nishree Attire · The collection</span>
          <h1 id="collection-title">{collection.name}</h1>
          <p>{collection.description}</p>
        </div>
      </section>
      <SubcategoryGrid categories={collection.children} />
    </div>
  );
}
