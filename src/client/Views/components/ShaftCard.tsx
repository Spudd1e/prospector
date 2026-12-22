import { useNavigate } from "react-router-dom";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { type Shaft } from "@/types";

interface ShaftCardProps {
  shaft: Shaft;
}

export function ShaftCard({ shaft }: ShaftCardProps) {
  const navigate = useNavigate();

  return (
    <Card
      className="hover:border-primary transition-colors cursor-pointer aspect-square"
      onClick={() => navigate(`/shafts/${shaft.id}`)}
    >
      <CardHeader>
        <CardTitle>{shaft.title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">
          Last updated: {new Date(shaft.updatedAt).toLocaleString()}
        </p>
      </CardContent>
    </Card>
  );
}
