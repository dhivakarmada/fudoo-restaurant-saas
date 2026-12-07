import { OrderingApp } from "@/components/ordering-app";
export default function TakeawayPage({ params, searchParams }: { params: { slug: string }; searchParams: { b?: string } }) { return <OrderingApp slug={params.slug} branchId={searchParams.b} />; }
