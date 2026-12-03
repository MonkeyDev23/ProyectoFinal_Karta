import { OwnerMenuView } from '@/features/owner/OwnerMenuView';

interface OwnerMenuPageProps {
  params: Promise<{ id: string }>;
}

export default async function OwnerMenuPage({ params }: OwnerMenuPageProps) {
  const { id } = await params;
  return <OwnerMenuView restaurantId={id} />;
}
