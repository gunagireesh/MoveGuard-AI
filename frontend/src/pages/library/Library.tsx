import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Camera, ClipboardPen, Star } from 'lucide-react'
import ExerciseIcon, { PicturePlaceholder } from '../../components/workout/ExerciseIcon'
import BackLink from '../../components/ui/BackLink'
import Button from '../../components/ui/Button'
import { usePerson } from '../../features/account/personStore'
import { CATALOGUE, CATEGORIES, findItem, type Category } from '../../features/library/catalogue'
import { favourites, toggleFavourite } from '../../features/library/favourites'
import { trackLink, useItemName } from '../../features/library/names'
import { workouts } from '../../features/workouts/store'
import { useT } from '../../i18n'

export function Library() {
  const t = useT()
  const nameOf = useItemName()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState<Category | ''>('')
  const [only, setOnly] = useState<'fav' | 'camera' | ''>('')
  const favs = new Set(favourites.useItems().map((f) => f.data.id))
  const needle = q.trim().toLowerCase()
  const list = CATALOGUE.filter(
    (c) =>
      (!category || c.category === category) &&
      (only !== 'fav' || favs.has(c.id)) &&
      (only !== 'camera' || c.tracker) &&
      (!needle || `${c.name} ${nameOf(c.id)} ${c.target} ${t(`cat.${c.category}`)}`.toLowerCase().includes(needle)),
  )
  const chip = (on: boolean, text: string, f: () => void) => <button key={text} type="button" className={`chip ${on ? 'chip--on' : ''}`} aria-pressed={on} onClick={f}>{text}</button>
  return (
    <div className="page">
      <h1 className="h1">{t('lib.title')}</h1>
      <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('c.search')} aria-label={t('c.search')} />
      <div className="chip-row">
        {chip(only === 'fav', t('lib.fav'), () => setOnly(only === 'fav' ? '' : 'fav'))}
        {chip(only === 'camera', t('lib.camera'), () => setOnly(only === 'camera' ? '' : 'camera'))}
        {CATEGORIES.map((c) => chip(category === c, t(`cat.${c}`), () => setCategory(category === c ? '' : c)))}
      </div>
      {list.length === 0 && <p>{t('lib.noMatch')}</p>}
      <ul className="lib-grid">
        {list.map((c) => (
          <li key={c.id} className="card card--light">
            <Link to={`/library/${c.id}`}>
              <ExerciseIcon id={c.tracker?.exercise ?? c.id} category={c.category} />
              <span><strong>{nameOf(c.id)}</strong><small>{t(`cat.${c.category}`)} · {t(`lv.${c.difficulty}`)}{c.tracker && ` · ${t('lib.camera')}`}</small></span>
            </Link>
            <Fav id={c.id} on={favs.has(c.id)} name={nameOf(c.id)} />
          </li>
        ))}
      </ul>
      <p className="note">{t('lib.notReviewed')}</p>
    </div>
  )
}

function Fav({ id, on, name }: { id: string; on: boolean; name: string }) {
  const t = useT()
  return (
    <button type="button" className={`icon-btn fav ${on ? 'is-on' : ''}`} aria-pressed={on} aria-label={`${t('lib.addFav')}: ${name}`} onClick={() => toggleFavourite(id)}>
      <Star size={22} fill={on ? 'currentColor' : 'none'} />
    </button>
  )
}

export function LibraryItem() {
  const t = useT()
  const nameOf = useItemName()
  const { language } = usePerson()
  const { id = '' } = useParams()
  const on = favourites.useItems().some((f) => f.data.id === id)
  const done = workouts.useItems().filter((w) => w.data.exercise === id).length
  const c = findItem(id)
  if (!c) return <div className="page page--narrow"><BackLink to="/library" /><p>{t('lib.noMatch')}</p></div>
  const list = (title: string, items: string[]) => <section><h2 className="h2">{title}</h2><ul className="bullet-list" lang="en">{items.map((i) => <li key={i}>{i}</li>)}</ul></section>
  return (
    <div className="page page--narrow">
      <BackLink to="/library" />
      <div className="row row--between"><h1 className="h1">{nameOf(id)}</h1><Fav id={id} on={on} name={nameOf(id)} /></div>
      <p className="note">{t(`cat.${c.category}`)} · {t(`lv.${c.difficulty}`)}{done > 0 && ` · ${t('lib.times', { n: done })}`}</p>
      <Button to={trackLink(c)} icon={c.tracker ? <Camera size={20} aria-hidden="true" /> : <ClipboardPen size={20} aria-hidden="true" />}>{t(c.tracker ? 'w.start' : 'lib.manual')}</Button>
      <section className="card card--light stack">
        <PicturePlaceholder id={c.tracker?.exercise ?? c.id} category={c.category} />
        {c.tracker && <p className="lead">{t(`how.${c.tracker.exercise as 'squat'}`)}</p>}
        <p lang="en"><strong>{t('lib.works')}:</strong> {c.target}<br /><strong>{t('lib.needs')}:</strong> {c.equipment}</p>
        {language !== 'en' && <p className="note">{t('lib.english')}</p>}
        {list(t('lib.how'), c.instructions)}
        {list(t('lib.mistakes'), c.mistakes)}
        {list(t('lib.safety'), c.safety)}
      </section>
      <p className="note">{t('lib.notReviewed')}</p>
    </div>
  )
}
