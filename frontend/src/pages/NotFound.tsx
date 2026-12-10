import { Compass } from 'lucide-react'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import EmptyState from '../components/ui/EmptyState'

export default function NotFound() {
  return (
    <div className="page">
      <Card>
        <EmptyState icon={Compass} title="Page not found" message="That page does not exist." action={<Button to="/">Back to dashboard</Button>} />
      </Card>
    </div>
  )
}
