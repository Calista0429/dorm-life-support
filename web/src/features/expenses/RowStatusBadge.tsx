import { Badge } from '../../components/ui/Badge'
import { rowStatus } from './rowStatus'

export function RowStatusBadge({ expense }: { expense: Parameters<typeof rowStatus>[0] }) {
  const { label, tone } = rowStatus(expense)
  return <Badge tone={tone}>{label}</Badge>
}
