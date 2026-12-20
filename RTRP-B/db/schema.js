/*
 * Schema as data, rendered for MySQL or SQLite. Migration is additive only:
 * it creates missing tables and adds missing columns. It never drops anything.
 * `users`, `skills` and `messages` come from the original SkillSwap project.
 */
const PK = { mysql: 'INT AUTO_INCREMENT PRIMARY KEY', sqlite: 'INTEGER PRIMARY KEY AUTOINCREMENT' };
const user = (col, extra = 'NOT NULL') => [`${col} INT ${extra}`, `FOREIGN KEY (${col}) REFERENCES users(id) ON DELETE CASCADE`];
const ref = (col, table, extra = 'NOT NULL') => [`${col} INT ${extra}`, `FOREIGN KEY (${col}) REFERENCES ${table}(id) ON DELETE CASCADE`];
// MySQL reads this as a comment. TiDB then numbers rows in order, as MySQL does.
const TIDB_IDS = ' /*T![auto_id_cache] AUTO_ID_CACHE 1 */';
const FLAG = (col, def = 0) => `${col} TINYINT NOT NULL DEFAULT ${def}`;

// [table, columns, { unique: [[name, cols]], index: [[name, cols]] }]; '#id' = auto key
const tables = [
    // --- Original SkillSwap tables, unchanged ---
    ['users', ['#id', 'username VARCHAR(255) UNIQUE', 'email VARCHAR(255) UNIQUE', 'password VARCHAR(255)', 'avatar TEXT', 'timeCredits INT DEFAULT 10', 'bio TEXT', 'role VARCHAR(255)', 'location VARCHAR(255)', 'website VARCHAR(255)', 'is_online BOOLEAN DEFAULT FALSE', 'last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP', 'created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP']],
    ['skills', ['#id', 'title VARCHAR(255)', 'description TEXT', 'category VARCHAR(255)', 'hours DECIMAL(5,2)', user('user_id', ''), 'created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP']],
    ['messages', ['#id', user('sender_id'), user('receiver_id'), 'text TEXT NOT NULL', 'created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP']],
    // --- SkillMint ---
    ['skill_catalog', ['id VARCHAR(40) PRIMARY KEY', 'name VARCHAR(80) NOT NULL', 'category VARCHAR(40) NOT NULL']],
    ['practice_challenges', ['id VARCHAR(40) PRIMARY KEY', 'title VARCHAR(160) NOT NULL', 'minutes INT NOT NULL', 'method VARCHAR(30) NOT NULL', 'skills TEXT NOT NULL']],
    ['student_profiles', [user('user_id', 'PRIMARY KEY'), 'college VARCHAR(160)', 'course VARCHAR(120)', 'year_of_study INT', "age_band VARCHAR(10) NOT NULL DEFAULT '18plus'", 'city VARCHAR(80)', 'headline VARCHAR(160)', 'bio TEXT', 'portfolio_url VARCHAR(500)', 'interests TEXT', "work_mode VARCHAR(10) NOT NULL DEFAULT 'any'", 'min_pay INT NOT NULL DEFAULT 0', "experience_level VARCHAR(10) NOT NULL DEFAULT 'none'", FLAG('onboarded'), 'dna TEXT', FLAG('discoverable', 1), FLAG('open_to_team')]],
    ['availability', [user('user_id', 'PRIMARY KEY'), "college_start VARCHAR(5) NOT NULL DEFAULT '09:00'", "college_end VARCHAR(5) NOT NULL DEFAULT '16:00'", "free_start VARCHAR(5) NOT NULL DEFAULT '17:00'", "free_end VARCHAR(5) NOT NULL DEFAULT '21:00'", 'days VARCHAR(40) NOT NULL', FLAG('weekend', 1), "weekend_start VARCHAR(5) NOT NULL DEFAULT '10:00'", "weekend_end VARCHAR(5) NOT NULL DEFAULT '18:00'", 'max_hours_week INT NOT NULL DEFAULT 8']],
    ['exam_periods', ['#id', user('user_id'), 'label VARCHAR(80) NOT NULL', 'start_date VARCHAR(10) NOT NULL', 'end_date VARCHAR(10) NOT NULL']],
    ['employer_profiles', [user('user_id', 'PRIMARY KEY'), 'org_name VARCHAR(160) NOT NULL', 'org_type VARCHAR(60)', 'about TEXT', 'website VARCHAR(500)', 'city VARCHAR(80)', "verification VARCHAR(20) NOT NULL DEFAULT 'unverified'"]],
    ['verification_records', ['#id', user('employer_id'), 'note TEXT', "status VARCHAR(20) NOT NULL DEFAULT 'requested'", 'decision_note TEXT', 'created_at DATETIME NOT NULL', 'decided_at DATETIME']],
    ['student_skills', ['#id', user('user_id'), 'skill_id VARCHAR(40) NOT NULL', 'proficiency INT NOT NULL DEFAULT 1', "source VARCHAR(10) NOT NULL DEFAULT 'manual'", 'reason VARCHAR(255)', 'FOREIGN KEY (skill_id) REFERENCES skill_catalog(id)'], { unique: [['uq_student_skill', 'user_id, skill_id']] }],
    ['files', ['#id', user('owner_id'), 'name VARCHAR(200) NOT NULL', 'mime VARCHAR(120) NOT NULL', 'size INT NOT NULL', 'data MEDIUMBLOB NOT NULL', 'created_at DATETIME NOT NULL']],
    ['skill_evidence', ['#id', user('user_id'), 'skill_id VARCHAR(40) NOT NULL', 'kind VARCHAR(20) NOT NULL', 'title VARCHAR(200) NOT NULL', 'detail TEXT', 'url VARCHAR(500)', 'file_id INT', 'method VARCHAR(30) NOT NULL', 'score INT', 'strength INT NOT NULL', 'source_id VARCHAR(40)', FLAG('visible', 1), 'created_at DATETIME NOT NULL', 'FOREIGN KEY (skill_id) REFERENCES skill_catalog(id)'], { index: [['idx_evidence_user', 'user_id, skill_id']] }],
    ['challenge_submissions', ['#id', user('user_id'), 'challenge_id VARCHAR(40) NOT NULL', 'answer TEXT NOT NULL', 'result TEXT NOT NULL', 'score INT', FLAG('passed'), 'created_at DATETIME NOT NULL', 'FOREIGN KEY (challenge_id) REFERENCES practice_challenges(id)'], { index: [['idx_submission_user', 'user_id, challenge_id']] }],
    ['gigs', ['#id', user('employer_id'), "workspace VARCHAR(10) NOT NULL DEFAULT 'live'", 'title VARCHAR(160) NOT NULL', 'category VARCHAR(40) NOT NULL', 'description TEXT NOT NULL', 'deliverables TEXT NOT NULL', 'payment INT', 'payment_terms VARCHAR(300)', 'minutes INT', 'deadline VARCHAR(10)', "work_mode VARCHAR(10) NOT NULL DEFAULT 'remote'", 'city VARCHAR(80)', FLAG('flexible', 1), "time_window VARCHAR(10) NOT NULL DEFAULT 'any'", "experience_level VARCHAR(10) NOT NULL DEFAULT 'none'", FLAG('adults_only'), FLAG('first_timer'), 'revisions INT', 'positions INT NOT NULL DEFAULT 1', "gig_type VARCHAR(12) NOT NULL DEFAULT 'individual'", 'team_size INT NOT NULL DEFAULT 1', 'upfront_fee INT NOT NULL DEFAULT 0', "status VARCHAR(12) NOT NULL DEFAULT 'open'", 'created_at DATETIME NOT NULL'], { index: [['idx_gigs_open', 'workspace, status']] }],
    ['gig_requirements', ['#id', ref('gig_id', 'gigs'), 'skill_id VARCHAR(40) NOT NULL', 'level INT NOT NULL DEFAULT 1', 'FOREIGN KEY (skill_id) REFERENCES skill_catalog(id)'], { unique: [['uq_gig_skill', 'gig_id, skill_id']] }],
    ['gig_views', ['#id', user('user_id'), ref('gig_id', 'gigs'), 'viewed_at DATETIME NOT NULL'], { unique: [['uq_gig_view', 'user_id, gig_id']] }],
    ['teams', ['#id', ref('gig_id', 'gigs'), user('lead_id'), 'name VARCHAR(80) NOT NULL', 'created_at DATETIME NOT NULL'], { unique: [['uq_team_lead_gig', 'gig_id, lead_id']] }],
    ['team_members', ['#id', ref('team_id', 'teams'), user('user_id'), 'skill_id VARCHAR(40) NOT NULL', 'responsibility VARCHAR(200)', 'share INT NOT NULL DEFAULT 0', "status VARCHAR(10) NOT NULL DEFAULT 'invited'", FLAG('agreed')], { unique: [['uq_team_member', 'team_id, user_id']] }],
    ['team_tasks', ['#id', ref('team_id', 'teams'), 'title VARCHAR(200) NOT NULL', 'assignee_id INT', FLAG('done'), 'created_at DATETIME NOT NULL']],
    ['team_messages', ['#id', ref('team_id', 'teams'), user('sender_id'), 'text TEXT NOT NULL', 'created_at DATETIME NOT NULL']],
    ['applications', ['#id', ref('gig_id', 'gigs'), user('student_id'), 'team_id INT', 'intro TEXT', 'availability_note VARCHAR(300)', 'evidence_ids TEXT', 'status VARCHAR(20) NOT NULL', 'match_score INT', 'rating INT', 'feedback TEXT', 'created_at DATETIME NOT NULL', 'updated_at DATETIME NOT NULL'], { unique: [['uq_application', 'gig_id, student_id']], index: [['idx_app_student', 'student_id, status']] }],
    ['application_history', ['#id', ref('application_id', 'applications'), 'from_status VARCHAR(20)', 'to_status VARCHAR(20) NOT NULL', 'actor_id INT', 'actor_role VARCHAR(10) NOT NULL', 'note TEXT', 'created_at DATETIME NOT NULL']],
    ['work_submissions', ['#id', ref('application_id', 'applications'), 'version INT NOT NULL', 'body TEXT', 'link VARCHAR(500)', 'file_id INT', "status VARCHAR(20) NOT NULL DEFAULT 'submitted'", 'feedback TEXT', 'created_at DATETIME NOT NULL', 'reviewed_at DATETIME'], { unique: [['uq_submission_version', 'application_id, version']] }],
    ['simulated_payments', ['#id', ref('application_id', 'applications'), user('student_id'), 'amount INT NOT NULL', "status VARCHAR(10) NOT NULL DEFAULT 'pending'", 'expected_date VARCHAR(10)', 'created_at DATETIME NOT NULL', 'received_at DATETIME'], { unique: [['uq_payment', 'application_id, student_id']] }],
    ['earning_milestones', ['#id', user('user_id'), 'code VARCHAR(30) NOT NULL', 'reached_at DATETIME NOT NULL', FLAG('seen')], { unique: [['uq_milestone', 'user_id, code']] }],
    ['notifications', ['#id', user('user_id'), 'kind VARCHAR(20) NOT NULL', 'title VARCHAR(200) NOT NULL', 'body VARCHAR(400)', 'link VARCHAR(200)', FLAG('is_read'), 'created_at DATETIME NOT NULL'], { index: [['idx_notification_user', 'user_id, is_read']] }],
    ['reports', ['#id', user('reporter_id'), "workspace VARCHAR(10) NOT NULL DEFAULT 'live'", 'target_type VARCHAR(12) NOT NULL', 'target_id INT NOT NULL', 'reason VARCHAR(60) NOT NULL', 'details TEXT', "status VARCHAR(12) NOT NULL DEFAULT 'open'", 'resolution TEXT', 'created_at DATETIME NOT NULL'], { unique: [['uq_report', 'reporter_id, target_type, target_id']], index: [['idx_report_target', 'target_type, target_id']] }],
    ['blocks', ['#id', user('blocker_id'), user('blocked_id')], { unique: [['uq_block', 'blocker_id, blocked_id']] }],
    // Simulated wallet. Only the ending of a made-up account number is ever stored.
    ['payout_methods', ['#id', user('user_id'), 'method VARCHAR(10) NOT NULL', 'holder_name VARCHAR(80) NOT NULL', 'provider VARCHAR(60) NOT NULL', 'ending VARCHAR(4) NOT NULL', 'created_at DATETIME NOT NULL']],
    ['withdrawals', ['#id', user('user_id'), 'request_key VARCHAR(40) NOT NULL', 'reference VARCHAR(30) NOT NULL', 'amount INT NOT NULL', 'fee INT NOT NULL DEFAULT 0', 'method VARCHAR(10) NOT NULL', 'holder_name VARCHAR(80) NOT NULL', 'provider VARCHAR(60) NOT NULL', 'ending VARCHAR(4) NOT NULL', "status VARCHAR(12) NOT NULL DEFAULT 'requested'", 'created_at DATETIME NOT NULL', 'updated_at DATETIME NOT NULL'], { unique: [['uq_withdrawal_request', 'user_id, request_key'], ['uq_withdrawal_reference', 'reference']], index: [['idx_withdrawal_user', 'user_id, status']] }],
    ['withdrawal_events', ['#id', ref('withdrawal_id', 'withdrawals'), 'status VARCHAR(12) NOT NULL', 'created_at DATETIME NOT NULL'], { unique: [['uq_withdrawal_event', 'withdrawal_id, status']] }],
    // Sessions ended by logging out, kept until they would have expired anyway.
    ['revoked_tokens', ['jti VARCHAR(36) PRIMARY KEY', 'expires_at DATETIME NOT NULL'], { index: [['idx_revoked_expiry', 'expires_at']] }],
    // Which schema version was set up last, so a fresh start can skip the check.
    ['app_state', ['name VARCHAR(40) PRIMARY KEY', 'value VARCHAR(100) NOT NULL']],
];

// Columns added to the original tables. Existing rows stay valid.
const addedColumns = [
    ['users', 'full_name', 'VARCHAR(120)'],
    ['users', 'account_type', "VARCHAR(10) NOT NULL DEFAULT 'student'"],
    ['users', 'workspace', "VARCHAR(10) NOT NULL DEFAULT 'live'"],
    ['users', 'suspended', 'TINYINT NOT NULL DEFAULT 0'],
    ['messages', 'is_read', 'TINYINT NOT NULL DEFAULT 0'],
];

function statements(dialect) {
    const out = [];
    for (const [name, cols, extra = {}] of tables) {
        const defs = []; const constraints = [];
        for (const c of cols) {
            if (c === '#id') defs.push(`id ${PK[dialect]}`);
            else if (Array.isArray(c)) { defs.push(c[0].trim()); constraints.push(c[1]); } else if (c.startsWith('FOREIGN')) constraints.push(c);
            else defs.push(c);
        }
        for (const [n, on] of extra.unique || []) constraints.push(`CONSTRAINT ${n} UNIQUE (${on})`);
        if (dialect === 'mysql') for (const [n, on] of extra.index || []) constraints.push(`INDEX ${n} (${on})`);
        out.push(`CREATE TABLE IF NOT EXISTS ${name} (\n    ${[...defs, ...constraints].join(',\n    ')}\n)${dialect === 'mysql' ? TIDB_IDS : ''}`);
        if (dialect === 'sqlite') for (const [n, on] of extra.index || []) out.push(`CREATE INDEX IF NOT EXISTS ${n} ON ${name} (${on})`);
    }
    return out;
}
module.exports = { statements, addedColumns, tables };
