import { OrderingApp } from "@/components/ordering-app";
export default function TablePage({ params }: { params: { token: string } }) { return <OrderingApp tableToken={params.token} />; }
