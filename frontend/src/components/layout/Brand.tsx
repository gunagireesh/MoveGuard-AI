import { Link } from 'react-router-dom'
import { APP } from '../../config/app'

export default function Brand() {
  return (
    <Link to="/" className="brand" aria-label={`${APP.name} home`}>
      <img src="/favicon.svg" alt="" width={32} height={32} />
      <span className="brand__text">
        MoveGuard <span className="brand__accent">AI</span>
      </span>
    </Link>
  )
}
