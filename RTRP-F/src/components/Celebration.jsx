import { useNavigate } from 'react-router-dom';
import { post } from '../lib/api';
import { Button, Modal } from './ui';

const COLORS = ['#ce2130', '#e8a598', '#15803d', '#f59e0b'];
export function Celebration({ onDone }) {
  const navigate = useNavigate();
  const close = async (to) => { await post('/student/mission/seen').catch(() => {}); if (to) navigate(to); onDone(); };
  return (
    <Modal open onClose={() => close()} title="You reached your First ₹500">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {Array.from({ length: 28 }, (_, i) => <span key={i} className="absolute top-0 h-3 w-2 rounded-sm opacity-0" style={{ left: `${(i * 37) % 100}%`, background: COLORS[i % 4], animation: `fall ${1.6 + (i % 5) * 0.25}s ease-in ${(i % 7) * 0.12}s 1` }} />)}
      </div>
      <p className="num text-5xl font-semibold text-win">₹500</p>
      <p className="mt-4 text-soft">You found a skill, proved it, got chosen and delivered. The money here is simulated. The proof in your passport is yours to build on.</p>
      <div className="mt-6 flex flex-wrap gap-3"><Button onClick={() => close('/passport')}>See my passport</Button><Button variant="outline" onClick={() => close()}>Keep going</Button></div>
    </Modal>
  );
}
