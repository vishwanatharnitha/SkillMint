/* About, Help and Privacy. */
const PAGES = {
  about: ['About SkillMint', [
    ['What it is', 'SkillMint helps students with no work experience find small paid gigs, prove their skills and reach their first ₹500.'],
    ['What is simulated', 'This is a hackathon prototype. Demo employers, gigs, verification and payments are fictional, and no real money moves.'],
    ['Credits', 'It is built on SkillSwap, an earlier student project. It is an independent entry and not an official Student Tribe product.'],
  ]],
  help: ['Help', [
    ['How do I start?', 'Create a student account and answer a few questions about what you already do. SkillMint suggests skills and matching gigs.'],
    ['When does my ₹500 progress move?', 'Only when an employer records a payment. Applications and pending payments do not count.'],
    ['How do withdrawals work?', 'Open Earnings and choose Withdraw Money. It is a simulation, so use made-up details. Withdrawing does not change your First ₹500 progress. To see a failed transfer and refund, use a bank name such as Fail Bank.'],
    ['How do I know a gig is safe?', 'Open the gig and read its Trust Radar, which lists warning signs. It cannot promise that a gig is safe. Never pay to get work.'],
    ['Something went wrong with a gig', 'Open the gig or application and choose the report option. Reports go to the SkillMint admin page for review.'],
  ]],
  privacy: ['Privacy', [
    ['What employers see', 'Your first name, last initial, skills and visible proof. Your college stays hidden while they evaluate you, and your email is never shown to them.'],
    ['What we never ask for', 'Identity documents, real bank details, phone numbers or one-time codes. We also never ask for banking passwords, PINs or CVVs.'],
    ['Payment methods', 'These are optional and for simulated withdrawals, so use made-up details. We save the name, the bank or UPI handle and the last 4 characters, never the full number. Only an employer with a payment due to you can see them. You can remove them in Privacy and settings. Withdrawal receipts keep a copy.'],
    ['Your controls', 'In Profile, under Privacy and settings, you can stop employers from discovering you, turn off team invitations and unblock people.'],
  ]],
};
export default function Info({ page }) {
  const [title, items] = PAGES[page];
  return <article><h1>{title}</h1><div className="mt-8 space-y-7">{items.map(([h, t]) => <section key={h}><h2>{h}</h2><p className="mt-1.5 text-soft">{t}</p></section>)}</div></article>;
}
