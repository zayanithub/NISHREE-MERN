import { Bell, Headphones, Heart, MapPin, Package, RefreshCw, Star, UserRound } from 'lucide-react';

export const accountNavigation = [
  { to: '/account', label: 'My Account', Icon: UserRound, end: true },
  { to: '/account/orders', label: 'My Orders', Icon: Package },
  { to: '/account/wishlist', label: 'Wishlist', Icon: Heart },
  { to: '/account/addresses', label: 'Address Book', Icon: MapPin },
  { to: '/account/reviews', label: 'Reviews & Ratings', Icon: Star },
  { to: '/account/returns', label: 'Returns & Exchanges', Icon: RefreshCw },
  { to: '/account/notifications', label: 'Notifications', Icon: Bell },
  { to: '/account/support', label: 'Support', Icon: Headphones },
];
