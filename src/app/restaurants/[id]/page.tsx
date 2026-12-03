import { RestaurantDetailView } from '@/features/restaurant/RestaurantDetailView';

interface RestaurantDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function RestaurantDetailPage({
  params,
}: RestaurantDetailPageProps) {
  const { id } = await params;
  return <RestaurantDetailView restaurantId={id} />;
}
