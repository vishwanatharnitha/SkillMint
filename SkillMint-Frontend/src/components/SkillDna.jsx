/* How much each area of everyday activity contributes to a student's skills. */
import { Progress } from './ui';

export function Strands({ strands }) {
  return (
    <ul className="card space-y-4 p-5">
      {strands.filter((s) => s.share).sort((a, b) => b.share - a.share).map((s) => (
        <li key={s.name}><div className="flex justify-between text-sm"><span className="font-semibold">{s.name}</span><span className="num text-mute">{s.share}%</span></div><Progress value={s.share} label={`${s.name}: ${s.share}%`} className="mt-1.5" /></li>
      ))}
    </ul>
  );
}
