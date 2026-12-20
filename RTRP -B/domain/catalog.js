const SKILLS = [
    { id: 'presentation-design', name: 'Presentation design', category: 'Design' },
    { id: 'canva', name: 'Canva', category: 'Design' },
    { id: 'graphic-design', name: 'Graphic design', category: 'Design' },
    { id: 'social-media-design', name: 'Social media design', category: 'Design' },
    { id: 'video-editing', name: 'Video editing', category: 'Design' },
    { id: 'excel', name: 'Spreadsheets & Excel', category: 'Data' },
    { id: 'data-entry', name: 'Data entry', category: 'Data' },
    { id: 'research', name: 'Research', category: 'Data' },
    { id: 'content-writing', name: 'Content writing', category: 'Writing' },
    { id: 'proofreading', name: 'Proofreading', category: 'Writing' },
    { id: 'caption-writing', name: 'Caption writing', category: 'Writing' },
    { id: 'web-development', name: 'Web development', category: 'Tech' },
    { id: 'tutoring', name: 'Tutoring', category: 'People' },
    { id: 'event-coordination', name: 'Event coordination', category: 'People' },
];
const CATEGORIES = ['Design', 'Data', 'Writing', 'Tech', 'People'];
const skillById = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
const skillName = (id) => skillById[id]?.name || id;

// Closely related skills earn partial credit in matching, and the reason says so.
const RELATED = {
    canva: ['presentation-design', 'social-media-design', 'graphic-design'],
    'graphic-design': ['canva', 'social-media-design'],
    'social-media-design': ['canva', 'graphic-design'],
    'presentation-design': ['canva'],
    excel: ['data-entry'],
    'data-entry': ['excel'],
    'content-writing': ['proofreading', 'caption-writing'],
    proofreading: ['content-writing'],
    'caption-writing': ['content-writing'],
    research: ['content-writing'],
};

// Skill DNA: things students already do, and the skills they quietly build.
const ACTIVITIES = [
    { id: 'presentations', label: 'Make the slides for group projects', skills: { 'presentation-design': 3, canva: 2 } },
    { id: 'spreadsheets', label: 'Keep lists, budgets or marks in a spreadsheet', skills: { excel: 3, 'data-entry': 2 } },
    { id: 'posters', label: 'Design posters or invites for college events', skills: { 'graphic-design': 3, canva: 2 } },
    { id: 'instagram', label: 'Create posts for a club or page', skills: { 'social-media-design': 3, 'caption-writing': 2, canva: 1 } },
    { id: 'reels', label: 'Edit reels or short videos', skills: { 'video-editing': 3 } },
    { id: 'assignments', label: 'Write assignments other people ask to read', skills: { 'content-writing': 3, research: 2 } },
    { id: 'corrections', label: "Fix grammar in friends' work", skills: { proofreading: 3, 'content-writing': 1 } },
    { id: 'websites', label: 'Build websites or small apps', skills: { 'web-development': 3 } },
    { id: 'explaining', label: 'Explain subjects to classmates before exams', skills: { tutoring: 3 } },
    { id: 'events', label: 'Organise college events or volunteers', skills: { 'event-coordination': 3 } },
];
const FREQUENCY = ['Never', 'Sometimes', 'Often'];

function analyseDna(answers) {
    const found = {};
    for (const a of ACTIVITIES) {
        const freq = Number(answers?.[a.id]) || 0;
        if (![1, 2].includes(freq)) continue;
        for (const [skill, weight] of Object.entries(a.skills)) {
            const entry = (found[skill] ||= { score: 0, sources: [] });
            entry.score += weight * freq;
            entry.sources.push({ activity: a.id, label: a.label, frequency: FREQUENCY[freq], points: weight * freq });
        }
    }
    const suggestions = Object.entries(found)
        .filter(([, v]) => v.score >= 2)
        .map(([id, v]) => {
            const top = [...v.sources].sort((x, y) => y.points - x.points)[0];
            return {
                skillId: id, name: skillName(id), category: skillById[id].category,
                strength: Math.min(100, Math.round((v.score / 6) * 100)),
                proficiency: v.score >= 6 ? 2 : 1,
                reason: `You ${top.frequency.toLowerCase()} ${top.label.charAt(0).toLowerCase()}${top.label.slice(1)}.`,
                sources: v.sources,
            };
        })
        .sort((x, y) => y.strength - x.strength || x.name.localeCompare(y.name));
    const totals = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
    for (const [id, v] of Object.entries(found)) totals[skillById[id].category] += v.score;
    const sum = Object.values(totals).reduce((a, b) => a + b, 0) || 1;
    const strands = CATEGORIES.map((c) => ({ name: c, share: Math.round((totals[c] / sum) * 100) }));
    return { suggestions, strands };
}

const andList = (items) => new Intl.ListFormat('en-GB').format(items);

module.exports = { andList, SKILLS, CATEGORIES, RELATED, ACTIVITIES, FREQUENCY, skillById, skillName, analyseDna };
