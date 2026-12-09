import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { catalogApi } from '../api/catalogApi';
import ProductCard from '../components/ProductCard';
import { ErrorState, LoadingState } from '../components/States';
import { Reveal } from '../components/Reveal';
import './NewArrivalsPage.css';

const isCancelledRequest = (error, signal) => signal?.aborted
  || error?.name === 'CanceledError'
  || error?.name === 'AbortError'
  || error?.code === 'ERR_CANCELED';

export default function NewArrivalsPage() {
  const [products, setProducts] = useState([]);
  const [productsStatus, setProductsStatus] = useState('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    catalogApi.products({ page: 1, limit: 8, sort: 'newest' }, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        setProducts(Array.isArray(response?.products) ? response.products : []);
        setProductsStatus('ready');
      })
      .catch((error) => {
        if (!isCancelledRequest(error, controller.signal)) setProductsStatus('error');
      });

    return () => controller.abort();
  }, [attempt]);

  const retryProducts = () => {
    setProductsStatus('loading');
    setAttempt((value) => value + 1);
  };

  return (
    <main className="new-arrivals-page">
      <div className="new-arrivals-shell">
        <section className="new-arrivals-intro" aria-labelledby="new-arrivals-title">
          <Reveal className="new-arrivals-intro-copy" distance={12} duration={0.55} amount={0.08}>
            <div className="new-arrivals-brand">
              <span className="new-arrivals-brand-rule" aria-hidden="true" />
              <span>NISHREE ATTIRE</span>
              <span className="new-arrivals-brand-rule" aria-hidden="true" />
            </div>
            <p className="new-arrivals-supporting-label">Just added to the collection</p>
            <h1 className="new-arrivals-title" id="new-arrivals-title">New arrivals</h1>
            <p className="new-arrivals-description">Meet the latest pieces selected from the live Nishree collection.</p>
          </Reveal>
        </section>

        <section className="new-arrivals-catalog" aria-label="Latest products">
          <div className="new-arrivals-catalog-topline">
            <span className="new-arrivals-catalog-label">FRESH FROM THE COLLECTION</span>
            <div className="new-arrivals-catalog-actions">
              <span className="new-arrivals-catalog-count">{productsStatus === 'ready' ? `${products.length.toString().padStart(2, '0')} PIECES` : 'JUST ADDED'}</span>
              <Link className="new-arrivals-view-all" to="/shop?sort=newest">See all new arrivals <ArrowRight size={15} aria-hidden="true" /></Link>
            </div>
          </div>

          {productsStatus === 'loading' ? (
            <LoadingState label="Finding the newest pieces…" compact />
          ) : productsStatus === 'error' ? (
            <ErrorState message="The newest pieces are unavailable just now." onRetry={retryProducts} />
          ) : products.length > 0 ? (
            <div className="new-arrivals-product-grid">
              {products.map((product, index) => (
                <ProductCard key={product._id || product.slug} product={product} index={index} priorityImage={index === 0} />
              ))}
            </div>
          ) : (
            <div className="new-arrivals-empty" role="status">
              <span className="new-arrivals-catalog-label">A pause in the edit</span>
              <p>There are no pieces to show here yet. Please return soon.</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
