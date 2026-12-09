import { ArrowUpRight, MapPin } from 'lucide-react';
import { formatDate } from '../utils/format';

const routeStops = [
  { x: 25, y: 112 },
  { x: 68, y: 84 },
  { x: 111, y: 103 },
  { x: 153, y: 75 },
  { x: 196, y: 94 },
  { x: 244, y: 70 },
  { x: 295, y: 99 },
];

const toDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const formatTimestamp = (date) => date
  ? date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
  : 'Timestamp not provided';

function PreShipmentRouteCard({ order, statusLabel, statusDetail }) {
  const address = order.shippingAddress || {};
  const orderStatus = String(order.orderStatus || '').toLowerCase();
  const destinationRegion = [address.city, address.state, address.postalCode].filter(Boolean).join(', ');
  const destination = destinationRegion || (address.addressLine1 ? 'Address on order' : 'Address unavailable');
  const destinationName = destinationRegion || (address.addressLine1 ? 'your delivery address' : 'an unavailable address');
  const updateDate = toDate(order.updatedAt || order.createdAt);
  const nextStep = {
    pending_payment: {
      label: 'Payment confirmation',
      detail: 'Preparation begins after payment is confirmed.',
    },
    confirmed: {
      label: 'Order preparation',
      detail: 'Your order is confirmed and queued for preparation.',
    },
    processing: {
      label: 'Courier handoff',
      detail: 'Carrier details will be added after the parcel is packed and handed over.',
    },
  }[orderStatus] || {
    label: 'Courier handoff',
    detail: 'Carrier details will appear when shipment tracking is available.',
  };
  const start = routeStops[0];
  const end = routeStops[routeStops.length - 1];

  return (
    <figure className="tracking-route-map is-pre-shipment" aria-labelledby="parcel-route-title">
      <div className="tracking-route-heading">
        <div>
          <h3 id="parcel-route-title">Delivery progress preview</h3>
          <p>Destination <strong>{destinationName}</strong></p>
        </div>
        <div className="tracking-route-heading-meta">
          <span className="tracking-route-status">Pre-shipment</span>
          <span><MapPin size={14} aria-hidden="true" /> Illustrative · not live</span>
        </div>
      </div>

      <div className="tracking-route-canvas">
        <svg viewBox="0 0 320 150" role="img" aria-labelledby="parcel-route-svg-title parcel-route-svg-description">
          <title id="parcel-route-svg-title">{`Order progress preview to ${destinationName}`}</title>
          <desc id="parcel-route-svg-description">An illustrative order progress diagram, not a carrier route, delivery estimate, or live location.</desc>
          <path className="shipment-map-road shipment-map-road-main" d="M25 112 C42 72 52 68 68 84 S95 121 111 103 S137 53 153 75 S181 117 196 94 S227 49 244 70 S278 119 295 99" />
          <circle className="tracking-route-stop is-current" cx={start.x} cy={start.y} r="5" />
          <circle className="tracking-route-stop is-destination" cx={end.x} cy={end.y} r="5" />
        </svg>
        <span className="tracking-route-map-note">Illustrative progress · no GPS</span>
      </div>

      <ol className="parcel-route-stages" aria-label="Order progress">
        <li className="is-current" aria-current="step">
          <span className="parcel-route-stage-label">Current order status</span>
          <strong>{statusLabel}</strong>
          <small>{statusDetail}</small>
          {updateDate
            ? <time dateTime={updateDate.toISOString()}>Order updated {formatTimestamp(updateDate)}</time>
            : <small>Update timestamp not available</small>}
        </li>
        <li className="is-next">
          <span className="parcel-route-stage-label">Next step</span>
          <strong>{nextStep.label}</strong>
          <small>{nextStep.detail}</small>
        </li>
        <li className="is-destination">
          <span className="parcel-route-stage-label">Delivery destination</span>
          <strong>{destination}</strong>
          <small>Delivery estimate not available before dispatch.</small>
        </li>
      </ol>

      <dl className="parcel-route-facts">
        <div><dt>Carrier</dt><dd>Assigned after dispatch</dd></div>
        <div><dt>Tracking reference</dt><dd>Added after dispatch</dd></div>
        <div><dt>Delivery estimate</dt><dd>Not available yet</dd></div>
      </dl>

      <figcaption className="tracking-route-caption">
        <span>This is an order progress illustration, not a live carrier route. Tracking details will appear after dispatch when available.</span>
      </figcaption>
    </figure>
  );
}

function CarrierParcelRouteCard({ order, shipment, rank, maxRank, statusLabel }) {
  const address = shipment.shippingAddress || order.shippingAddress || {};
  const isReturning = shipment.status === 'returned_to_sender';
  const isCancelled = shipment.status === 'cancelled';
  const isDelivered = shipment.status === 'delivered';
  const destination = isReturning
    ? 'Returning to sender'
    : isCancelled
      ? 'Shipment cancelled'
      : [address.city, address.state, address.postalCode].filter(Boolean).join(', ') || 'Delivery address on order';
  const destinationName = isReturning
    ? 'the sender'
    : isCancelled
      ? 'cancelled shipment'
      : [address.city, address.state].filter(Boolean).join(', ') || 'your delivery address';
  const destinationStageLabel = isReturning ? 'Return status' : isCancelled ? 'Shipment status' : 'Delivery destination';
  const currentIndex = Number.isInteger(rank) && rank >= 0
    ? Math.min(rank, Math.max(0, maxRank))
    : 0;
  const progress = maxRank > 0 ? (currentIndex / maxRank) * 100 : 0;
  const currentStop = routeStops[currentIndex] || routeStops[0];
  const startDate = toDate(shipment.shippedAt || shipment.createdAt || order.createdAt);
  const updateDate = toDate(shipment.lastTrackingUpdateAt);
  const estimatedDate = toDate(shipment.estimatedDeliveryAt);
  const deliveredDate = toDate(shipment.deliveredAt);
  const destinationDetail = isReturning
    ? 'Contact customer care for return updates'
    : isCancelled
      ? 'No delivery is expected for this shipment'
      : isDelivered
        ? deliveredDate ? `Delivered ${formatTimestamp(deliveredDate)}` : 'Marked as delivered'
        : estimatedDate ? `Estimated ${formatDate(estimatedDate)}` : 'Estimated date not available';
  const startLabel = shipment.shippedAt
    ? 'Carrier handoff'
    : shipment.createdAt
      ? 'Shipment record created'
      : 'Order recorded';
  const carrier = shipment.carrier || 'Carrier not assigned';
  const trackingNumber = shipment.trackingNumber || 'Not provided';
  const serviceType = shipment.serviceType
    ? shipment.serviceType.replaceAll('_', ' ').replace(/^\w/, (letter) => letter.toUpperCase())
    : 'Not provided';

  return (
    <figure className="tracking-route-map" aria-labelledby="parcel-route-title">
      <div className="tracking-route-heading">
        <div>
          <h3 id="parcel-route-title">Delivery route</h3>
          <p>To <strong>{destinationName}</strong></p>
        </div>
        <div className="tracking-route-heading-meta">
          <span className="tracking-route-status">{statusLabel}</span>
          <span><MapPin size={14} aria-hidden="true" /> Schematic · not to scale</span>
        </div>
      </div>

      <div className="tracking-route-canvas">
        <svg viewBox="0 0 320 150" role="img" aria-labelledby="parcel-route-svg-title parcel-route-svg-description">
          <title id="parcel-route-svg-title">{`Illustrative shipment progress to ${destinationName}`}</title>
          <desc id="parcel-route-svg-description">A schematic progress path based on carrier status. It does not show real route coordinates or the courier's location.</desc>
          <path className="shipment-map-road shipment-map-road-main" d="M25 112 C42 72 52 68 68 84 S95 121 111 103 S137 53 153 75 S181 117 196 94 S227 49 244 70 S278 119 295 99" />
          <path className="tracking-route-travelled" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - progress} d="M25 112 C42 72 52 68 68 84 S95 121 111 103 S137 53 153 75 S181 117 196 94 S227 49 244 70 S278 119 295 99" />
          {routeStops.map((stop, index) => (
            <circle
              className={`tracking-route-stop${index < currentIndex ? ' is-complete' : ''}${index === currentIndex ? ' is-current' : ''}`}
              cx={stop.x}
              cy={stop.y}
              r={index === currentIndex ? 5 : 3.5}
              key={index}
            />
          ))}
          <circle className="tracking-route-pulse" cx={currentStop.x} cy={currentStop.y} r="12" aria-hidden="true" />
          <circle className="tracking-route-current-point" cx={currentStop.x} cy={currentStop.y} r="4" aria-hidden="true" />
        </svg>
        <span className="tracking-route-map-note">Status progress · no live GPS</span>
      </div>

      <ol className="parcel-route-stages" aria-label="Carrier journey details">
        <li className="is-complete">
          <span className="parcel-route-stage-label">Shipment start</span>
          <strong>{startLabel}</strong>
          {startDate
            ? <time dateTime={startDate.toISOString()}>{formatTimestamp(startDate)}</time>
            : <small>Carrier timestamp not provided</small>}
        </li>
        <li className="is-current" aria-current="step">
          <span className="parcel-route-stage-label">Latest carrier update</span>
          <strong>{statusLabel}</strong>
          {updateDate
            ? <time dateTime={updateDate.toISOString()}>{formatTimestamp(updateDate)}</time>
            : <small>Carrier timestamp not provided</small>}
        </li>
        <li className="is-destination">
          <span className="parcel-route-stage-label">{destinationStageLabel}</span>
          <strong>{destination}</strong>
          <small>{destinationDetail}</small>
        </li>
      </ol>

      <dl className="parcel-route-facts">
        <div><dt>Carrier</dt><dd>{carrier}</dd></div>
        <div><dt>Tracking reference</dt><dd>{trackingNumber}</dd></div>
        <div><dt>Delivery service</dt><dd>{serviceType}</dd></div>
      </dl>

      <figcaption className="tracking-route-caption">
        <span>Carrier route and live vehicle coordinates are not available.</span>
        {shipment.trackingUrl && (
          <a href={shipment.trackingUrl} target="_blank" rel="noreferrer">
            Track with {shipment.carrier || 'carrier'} <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        )}
      </figcaption>
    </figure>
  );
}

export default function ParcelRouteCard(props) {
  return props.shipment
    ? <CarrierParcelRouteCard {...props} />
    : <PreShipmentRouteCard {...props} />;
}
