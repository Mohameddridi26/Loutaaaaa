const { createRequire } = require('module');
const path = require('path');

// Reuse backend deps (mysql2, dotenv)
const backendRequire = createRequire(path.join(__dirname, '..', 'backend', 'package.json'));
const mysql = backendRequire('mysql2/promise');
const bcrypt = backendRequire('bcrypt');

const DB_NAME = process.env.DB_NAME || 'fithub_db';
const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_USER = process.env.DB_USER || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);

async function seed() {
  console.log(`\n=== FitHub DB Seed (TN names) ===\n`);
  console.log(`Host: ${DB_HOST}:${DB_PORT}  User: ${DB_USER}  Database: ${DB_NAME}\n`);

  const conn = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    multipleStatements: true,
  });

  // Coaches (users + coaches)
  const coaches = [
    { id: 'coach-001', nom: 'Ben Salah', prenom: 'Yassine', email: 'yassine.bensalah@fithub.tn', tel: '+21620123456' },
    { id: 'coach-002', nom: 'Trabelsi', prenom: 'Nour', email: 'nour.trabelsi@fithub.tn', tel: '+21622123456' },
    { id: 'coach-003', nom: 'Gharbi', prenom: 'Sami', email: 'sami.gharbi@fithub.tn', tel: '+21623123456' },
    { id: 'coach-004', nom: 'Haddad', prenom: 'Meriem', email: 'meriem.haddad@fithub.tn', tel: '+21624123456' },
  ];

  const admin = {
    id: 'admin-001',
    nom: 'Admin',
    prenom: 'FitZone',
    email: 'admin@fitzone.com',
    tel: null,
    passwordPlain: process.env.ADMIN_PASSWORD || 'admin123',
  };

  // Members (users) - 30 profils pour dashboard (nouveaux / a_renouveler / expires)
  const prenoms = [
    'Aya', 'Ahmed', 'Oussama', 'Rahma', 'Youssef', 'Meriem', 'Sarra', 'Walid', 'Ines', 'Amine',
    'Hela', 'Nour', 'Sami', 'Imen', 'Hichem', 'Mariem', 'Skander', 'Jihen', 'Rim', 'Nizar',
    'Aymen', 'Lina', 'Malek', 'Nada', 'Hedi', 'Leila', 'Karim', 'Wafa', 'Bilel', 'Asma'
  ];
  const noms = [
    'Bouazizi', 'Jlassi', 'Khelifi', 'Ben Youssef', 'Trabelsi', 'Gharbi', 'Haddad', 'Mansouri', 'Ben Ali', 'Saidi',
    'Hamdi', 'Sellami', 'Karray', 'Mrad', 'Nouira', 'Zoghlami', 'Abid', 'Bouraoui', 'Aouadi', 'Rekik',
    'Brahmi', 'Sassi', 'Mekki', 'Zaier', 'Tlili', 'Baccar', 'Mejri', 'Lajmi', 'Chaari', 'Dridi'
  ];
  const cinPrefixes = ['044', '099', '144', '188'];
  const members = Array.from({ length: 30 }, (_, idx) => {
    const i = idx + 1;
    const id = `membre-${String(i).padStart(3, '0')}`;
    const prenom = prenoms[idx % prenoms.length];
    const nom = noms[idx % noms.length];
    const email = `${prenom.toLowerCase()}.${nom.toLowerCase().replace(/\s+/g, '')}.${String(i).padStart(2, '0')}@fithub.tn`;
    const tel = `+2162${String(1000000 + i).slice(-7)}`;
    const cin = `${cinPrefixes[idx % cinPrefixes.length]}${String(10000 + i).slice(-5)}`;
    const sexe = idx % 2 === 0 ? 'femme' : 'homme';
    return { id, nom, prenom, email, tel, cin, sexe };
  });

  // NOTE: passwords are demo-only. Real app should create hashed passwords via backend APIs.
  // For convenience, all seeded users get the same password.
  const seededPasswordPlain = process.env.SEED_PASSWORD || 'Fithub@123';
  const seededPasswordHash = await bcrypt.hash(seededPasswordPlain, 10);
  console.log(`Seed password for all inserted users: ${seededPasswordPlain}`);

  const adminPasswordHash = await bcrypt.hash(admin.passwordPlain, 10);
  console.log(`Admin login: ${admin.email} / ${admin.passwordPlain}`);

  console.log('Seeding users (coaches + members)...');
  await conn.query(
    `INSERT INTO users (id, nom, prenom, sexe, email, password, role, telephone, cin, statut_membre, numero_membre)
     VALUES ?
     ON DUPLICATE KEY UPDATE
       nom=VALUES(nom),
       prenom=VALUES(prenom),
       sexe=VALUES(sexe),
       telephone=VALUES(telephone),
       cin=VALUES(cin),
       role=VALUES(role),
       statut_membre=VALUES(statut_membre),
       numero_membre=VALUES(numero_membre)`,
    [
      [
        [admin.id, admin.nom, admin.prenom, null, admin.email, adminPasswordHash, 'admin', admin.tel, null, null, null],
        ...coaches.map((c) => [c.id, c.nom, c.prenom, null, c.email, seededPasswordHash, 'coach', c.tel, null, null, null]),
        ...members.map((m, idx) => [
          m.id,
          m.nom,
          m.prenom,
          m.sexe,
          m.email,
          seededPasswordHash,
          'membre',
          m.tel,
          m.cin,
          'ACTIF',
          `MBR${String(idx + 1).padStart(4, '0')}`,
        ]),
      ],
    ]
  );

  console.log('Seeding coaches table...');
  await conn.query(
    `INSERT INTO coaches (id, user_id, tel)
     VALUES ?
     ON DUPLICATE KEY UPDATE tel=VALUES(tel)`,
    [coaches.map((c) => [`coaches-${c.id}`, c.id, c.tel])]
  );

  console.log('Seeding coach specialities (max 2 each)...');
  const coachSpecialites = [
    ['coaches-coach-001', 'Musculation'],
    ['coaches-coach-001', 'Crossfit'],
    ['coaches-coach-002', 'Yoga'],
    ['coaches-coach-002', 'Pilates'],
    ['coaches-coach-003', 'Boxe'],
    ['coaches-coach-003', 'Zumba'],
    ['coaches-coach-004', 'Musculation'],
    ['coaches-coach-004', 'Yoga'],
  ];
  // Idempotent: reset these coaches' specialities then insert exactly two each
  const coachIds = [...new Set(coachSpecialites.map(([coachId]) => coachId))];
  await conn.query(
    `DELETE FROM coach_specialites WHERE coach_id IN (${coachIds.map(() => '?').join(',')})`,
    coachIds
  );
  await conn.query(
    `INSERT INTO coach_specialites (coach_id, specialite)
     VALUES ?`,
    [coachSpecialites]
  );

  console.log('Seeding subscriptions (abonnements)...');
  const memberIds = members.map((m) => m.id);

  // Nettoyage global des donnees membres existantes pour garantir 30 profils cibles.
  await conn.query(`DELETE FROM auth_login_attempts WHERE email LIKE '%@fithub.tn'`);
  await conn.query(`DELETE FROM paiements WHERE user_id IN (SELECT id FROM users WHERE role = 'membre')`);
  await conn.query(`DELETE FROM inscriptions WHERE user_id IN (SELECT id FROM users WHERE role = 'membre')`);
  await conn.query(`DELETE FROM abonnements WHERE user_id IN (SELECT id FROM users WHERE role = 'membre')`);
  await conn.query(
    `DELETE FROM users
     WHERE role = 'membre'
       AND id NOT IN (${memberIds.map(() => '?').join(',')})`,
    memberIds
  );

  const typeMap = ['Mensuel', 'Trimestriel', 'Annuel'];
  const tarifMap = { Mensuel: 'mensuel', Trimestriel: 'trimestriel', Annuel: 'annuel' };
  const priceMap = { Mensuel: 160.0, Trimestriel: 420.0, Annuel: 1460.0 };
  const durationMap = { Mensuel: 30, Trimestriel: 90, Annuel: 365 };
  const now = new Date();

  const seededRows = members.map((member, idx) => {
    const type = typeMap[idx % typeMap.length];
    const tarifId = tarifMap[type];
    const prix = priceMap[type];
    const durationDays = durationMap[type];

    // 10 nouveaux (actifs recents), 10 a renouveler (fin <= 3 jours), 10 expires
    let statut = 'actif';
    let dateDebut = new Date(now);
    let dateFin = new Date(now);

    if (idx < 10) {
      dateDebut = new Date(now.getTime() - (5 + idx) * 24 * 60 * 60 * 1000);
      dateFin = new Date(dateDebut.getTime() + durationDays * 24 * 60 * 60 * 1000);
      statut = 'actif';
    } else if (idx < 20) {
      const daysToExpire = idx % 4; // 0..3
      dateFin = new Date(now.getTime() + daysToExpire * 24 * 60 * 60 * 1000);
      dateDebut = new Date(dateFin.getTime() - durationDays * 24 * 60 * 60 * 1000);
      statut = 'a_renouveler';
    } else {
      const daysExpired = 5 + (idx % 10); // >= 5 jours
      dateFin = new Date(now.getTime() - daysExpired * 24 * 60 * 60 * 1000);
      dateDebut = new Date(dateFin.getTime() - durationDays * 24 * 60 * 60 * 1000);
      statut = 'expire';
    }

    const dateSoumission = new Date(dateDebut.getTime() - 2 * 24 * 60 * 60 * 1000);

    return {
      member,
      type,
      tarifId,
      prix,
      statut,
      dateDebut,
      dateFin,
      dateSoumission,
    };
  });

  console.log('Seeding inscriptions (100% criteres complets, paiement especes)...');
  await conn.query(
    `INSERT INTO inscriptions (
      id, user_id, nom, prenom, email, telephone, cin,
      date_soumission, statut,
      certificat_medical, assurance, photo,
      type_abonnement_demande, methode_paiement,
      photo_path, certificat_medical_path, assurance_path
    ) VALUES ?`,
    [
      seededRows.map((row, idx) => [
        `ins-seed-${String(idx + 1).padStart(3, '0')}`,
        row.member.id,
        row.member.nom,
        row.member.prenom,
        row.member.email,
        row.member.tel,
        row.member.cin,
        row.dateSoumission,
        'valide',
        1,
        1,
        1,
        row.type,
        'especes',
        `/uploads/photos/${row.member.id}.jpg`,
        `/uploads/certificats/${row.member.id}.pdf`,
        `/uploads/assurances/${row.member.id}.pdf`,
      ]),
    ]
  );

  console.log('Seeding cash payments for all subscriptions...');
  await conn.query(
    `INSERT INTO paiements (user_id, inscription_id, methode, details_json, montant, note)
     VALUES ?`,
    [
      seededRows.map((row, idx) => [
        row.member.id,
        `ins-seed-${String(idx + 1).padStart(3, '0')}`,
        'especes',
        JSON.stringify({ source: 'seed', status: 'cash_collected' }),
        row.prix,
        'Paiement espece (seed)',
      ]),
    ]
  );

  await conn.query(
    `INSERT INTO abonnements (id, user_id, tarif_id, type, prix, date_debut, date_fin, statut, renouvellement_auto)
     VALUES ?
     ON DUPLICATE KEY UPDATE
       tarif_id=VALUES(tarif_id),
       type=VALUES(type),
       prix=VALUES(prix),
       date_debut=VALUES(date_debut),
       date_fin=VALUES(date_fin),
       statut=VALUES(statut),
       renouvellement_auto=VALUES(renouvellement_auto)`,
    [
      seededRows.map((row, idx) => [
        `ab-seed-${String(idx + 1).padStart(3, '0')}`,
        row.member.id,
        row.tarifId,
        row.type,
        row.prix,
        row.dateDebut,
        row.dateFin,
        row.statut,
        0,
      ]),
    ]
  );

  const [[counts]] = await conn.query(
    `SELECT
      (SELECT COUNT(*) FROM users) as users,
      (SELECT COUNT(*) FROM coaches) as coaches,
      (SELECT COUNT(*) FROM abonnements) as abonnements,
      (SELECT COUNT(*) FROM inscriptions WHERE methode_paiement = 'especes') as inscriptions_especes,
      (SELECT COUNT(*) FROM abonnements WHERE statut = 'actif') as abonnements_actifs,
      (SELECT COUNT(*) FROM abonnements WHERE statut = 'a_renouveler') as abonnements_a_renouveler,
      (SELECT COUNT(*) FROM abonnements WHERE statut = 'expire') as abonnements_expires`
  );

  console.log('\n=== Seed done ===');
  console.log(`Users: ${counts.users}  Coaches: ${counts.coaches}  Abonnements: ${counts.abonnements}`);
  console.log(`Abonnements actifs: ${counts.abonnements_actifs}  A renouveler: ${counts.abonnements_a_renouveler}  Expires: ${counts.abonnements_expires}`);
  console.log(`Inscriptions paiement espece: ${counts.inscriptions_especes}\n`);

  await conn.end();
}

seed().catch((err) => {
  console.error('\n✖ Seed failed:', err.message);
  process.exit(1);
});

