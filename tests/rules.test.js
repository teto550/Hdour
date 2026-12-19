// اختبار قواعد Firestore (firestore.rules) على الـ emulator. محتاج Java و Node.
// التشغيل:  cd tests && npm install && npm test
// كل سطر PASS/FAIL بيشرح سيناريو. لو غيّرت القواعد وفيه سطر FAIL، يا إما القاعدة غلط يا إما الاختبار محتاج يتحدّث.
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = async (name, p) => { try { await assertSucceeds(p); pass++; console.log('  PASS ', name); } catch (e) { fail++; console.log('  FAIL ', name, '(expected allow):', String(e.message).slice(0, 110)); } };
const no = async (name, p) => { try { await assertFails(p); pass++; console.log('  PASS ', name); } catch (e) { fail++; console.log('  FAIL ', name, '(expected deny)'); } };
const ADMIN_EMAIL = 'devidemele@gmail.com';

(async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-hdour', firestore: { rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8089 } });
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    const sv = (id, d) => db.doc('servants/' + id).set({ name: id, email: id.toLowerCase() + '@x.com', role: 'servant', status: 'approved', ...d });
    await sv('ADM', { email: ADMIN_EMAIL, role: 'admin' });
    await sv('S1', { assignedClass: 'c1' });
    await sv('S2', { assignedClass: 'c2' });
    await sv('NOCLS', { assignedClass: '' });
    await sv('SUP', { role: 'supervisor', assignedClass: 'c1' });
    await sv('BABY', { assignedClass: 'b1' });
    await sv('PAR', { assignedClass: 'parents' });
    await sv('PEND', { status: 'pending', assignedClass: 'c1' });
    await sv('PEND2', { status: 'pending', assignedClass: 'c1' });
    await sv('PENDADM', { status: 'pending', role: 'admin' });
    await sv('PENDC2', { status: 'pending', assignedClass: 'c2' });
    await db.doc('config/classGroups').set({ babyKg: ['b1', 'b2', 'k1'] });
    await db.doc('config/meta').set({ studentsRev: 1 });
    await db.doc('classes/c1').set({ name: 'أولى' });
    await db.doc('roles/r1').set({ name: 'دور', pendingNames: ['أ', 'ب', 'ج', 'د', 'ه', 'و', 'ز'] });
    await db.doc('students/k1').set({ name: 'مخدوم 1', classSection: 'c1' });
    await db.doc('students/k2').set({ name: 'مخدوم 2', classSection: 'c2' });
    await db.doc('students/kb').set({ name: 'بيبي', classSection: 'b2' });
    await db.doc('students/knone').set({ name: 'لسه متقسمش', classSection: '' });
    await db.doc('students/p1').set({ name: 'ولي أمر', classSection: 'parents' });
    await db.doc('attendance/a1').set({ studentId: 'k1', classSection: 'c1' });
    await db.doc('verses/v1').set({ studentId: 'k1', classSection: 'c1' });
    const ne = (c, n) => ({ c, l: '', n });
    await db.doc('nameIndex/مخدوم1').set({ ids: { k1: ne('c1', 'مخدوم 1') } });
    await db.doc('nameIndex/n_mix').set({ ids: { k1: ne('c1', 'مخدوم 1'), k2: ne('c2', 'مخدوم 2') } });
    await db.doc('messageTemplates/t1').set({ name: 'رسالة S1', text: 'x', classSection: 'c1', createdBy: 'S1' });
    await db.doc('messageTemplates/t2').set({ name: 'رسالة S2', text: 'x', classSection: 'c2', createdBy: 'S2' });
    await db.doc('messageTemplates/tOld').set({ name: 'رسالة قديمة', text: 'x', classSection: 'c1' });
    await db.doc('activityLog/l1').set({ uid: 'S1', action: 'x' });
  });
  const as = (uid, email) => env.authenticatedContext(uid, { email: email || uid.toLowerCase() + '@x.com', email_verified: true }).firestore();
  const anon = env.unauthenticatedContext().firestore();
  const ADM = as('ADM', ADMIN_EMAIL), S1 = as('S1'), S2 = as('S2'), NOCLS = as('NOCLS'), SUP = as('SUP'), BABY = as('BABY'), PAR = as('PAR'), PEND = as('PEND');

  console.log('== فورم التسجيل (من غير تسجيل دخول)');
  await no('أي حد من غير حساب يقرا الفصول', anon.doc('classes/c1').get());
  await no('أي حد من غير حساب يعرض الفصول', anon.collection('classes').get());
  await no('أي حد من غير حساب يقرا الأدوار وأسماء pendingNames', anon.doc('roles/r1').get());
  await no('أي حد من غير حساب يعرض الأدوار', anon.collection('roles').get());
  const FRESH = as('FRESH'); // عمل حساب (خطوة 1 في التسجيل) ولسه معندوش مستند خادم
  await ok('حساب جديد (خطوة 2 في التسجيل) يعرض الفصول', FRESH.collection('classes').get());
  await ok('حساب جديد (خطوة 2 في التسجيل) يعرض الأدوار', FRESH.collection('roles').get());
  await no('أي حد يقرا المخدومين', anon.doc('students/k1').get());
  await no('أي حد يقرا الخدام', anon.collection('servants').get());
  await no('أي حد يكتب فصل', anon.doc('classes/cX').set({ name: 'x' }));

  console.log('== التسجيل');
  const NEW = as('NEW');
  await no('حساب جديد يسجّل نفسه أدمن', NEW.doc('servants/NEW').set({ name: 'n', email: 'new@x.com', role: 'admin', status: 'pending' }));
  await no('حساب جديد يسجّل نفسه معتمد', NEW.doc('servants/NEW').set({ name: 'n', email: 'new@x.com', role: 'servant', status: 'approved' }));
  await no('حساب جديد بإيميل مش بتاعه', NEW.doc('servants/NEW').set({ name: 'n', email: 'other@x.com', role: 'servant', status: 'pending' }));
  await no('حساب جديد يسجّل مكان حد تاني', NEW.doc('servants/OTHER').set({ name: 'n', email: 'new@x.com', role: 'servant', status: 'pending' }));
  await no('حساب جديد يحط عدّادات حضور لنفسه', NEW.doc('servants/NEW').set({ name: 'n', email: 'new@x.com', role: 'servant', status: 'pending', sscCount: 50 }));
  await ok('حساب جديد pending عادي', NEW.doc('servants/NEW').set({ name: 'n', email: 'new@x.com', role: 'servant', status: 'pending' }));
  await ok('حساب جديد يطلب يبقى مسؤول فصل (pending)', as('NEWSUP').doc('servants/NEWSUP').set({ name: 'n', email: 'newsup@x.com', role: 'supervisor', status: 'pending' }));
  const FAKE = env.authenticatedContext('FAKE', { email: ADMIN_EMAIL, email_verified: false }).firestore();
  await no('إيميل الأدمن من غير تأكيد ميبقاش أدمن', FAKE.doc('servants/FAKE').set({ name: 'x', email: ADMIN_EMAIL, role: 'admin', status: 'approved' }));
  const REAL = env.authenticatedContext('REAL', { email: ADMIN_EMAIL, email_verified: true }).firestore();
  await ok('الأدمن الأساسي بإيميل متأكد يعمل حسابه أدمن', REAL.doc('servants/REAL').set({ name: 'x', email: ADMIN_EMAIL, role: 'admin', status: 'approved' }));

  console.log('== حساب الخادم');
  await ok('الخادم يقرا حسابه', S1.doc('servants/S1').get());
  await no('الخادم يقرا حساب خادم تاني', S1.doc('servants/S2').get());
  await no('الخادم يعرض كل الخدام', S1.collection('servants').get());
  await ok('مسؤول الفصل يعرض الخدام', SUP.collection('servants').get());
  await ok('الخادم يعدّل اسمه وتليفونه وتاريخ ميلاده', S1.doc('servants/S1').update({ name: 'جديد', phone: '011', dob: '2000-01-01' }));
  await no('الخادم يغيّر دوره لأدمن', S1.doc('servants/S1').update({ role: 'admin' }));
  await no('الخادم يغيّر فصله بنفسه', S1.doc('servants/S1').update({ assignedClass: 'c1,c2' }));
  await no('الخادم يزوّد عدّاد حضوره', S1.doc('servants/S1').update({ meetingCount: 99 }));
  await no('حساب pending يعتمد نفسه', PEND.doc('servants/PEND').update({ status: 'approved' }));
  await no('الخادم يمسح حساب', S1.doc('servants/S2').delete());

  console.log('== مسؤول الفصل');
  await ok('مسؤول الفصل يقبل طلب انضمام', SUP.doc('servants/PEND2').update({ status: 'approved' }));
  await no('مسؤول الفصل يقبل طلب حد طالب أدمن', SUP.doc('servants/PENDADM').update({ status: 'approved' }));
  await no('مسؤول الفصل يغيّر فصل خادم', SUP.doc('servants/S2').update({ assignedClass: 'c1' }));
  await no('مسؤول الفصل يخلّي خادم أدمن', SUP.doc('servants/S2').update({ role: 'admin' }));
  await ok('مسؤول الفصل يزوّد عدّاد حضور خادم في فصله', SUP.doc('servants/S1').update({ meetingCount: 3 }));
  await no('مسؤول الفصل يزوّد عدّاد خادم في فصل تاني', SUP.doc('servants/S2').update({ meetingCount: 3 }));
  await no('مسؤول الفصل يقبل طلب انضمام لفصل مش بتاعه', SUP.doc('servants/PENDC2').update({ status: 'approved' }));
  await ok('مسؤول الفصل يسجّل حضور خادم في فصله', SUP.doc('servantAttendance/x').set({ servantId: 'S1', date: 'd', activity: 'meeting' }));
  await ok('مسؤول الفصل يلغي حضور خادم في فصله', SUP.doc('servantAttendance/x').delete());
  await no('مسؤول الفصل يسجّل حضور خادم في فصل تاني', SUP.doc('servantAttendance/x2').set({ servantId: 'S2', date: 'd', activity: 'meeting' }));
  await ok('الأدمن يسجّل حضور أي خادم', ADM.doc('servantAttendance/x3').set({ servantId: 'S2', date: 'd', activity: 'meeting' }));
  await no('الخادم يسجّل حضور الخدام', S1.doc('servantAttendance/y').set({ servantId: 'S2' }));
  await ok('مسؤول الفصل يقرا السجل', SUP.doc('activityLog/l1').get());

  console.log('== المخدومين: كل خادم فصوله بس');
  await ok('S1 يقرا مخدوم فصله', S1.doc('students/k1').get());
  await no('S1 يقرا مخدوم فصل تاني', S1.doc('students/k2').get());
  await ok('S1 يعمل query على فصله', S1.collection('students').where('classSection', 'in', ['c1']).get());
  await no('S1 يعمل query على كل المخدومين', S1.collection('students').get());
  await no('خادم من غير فصل يقرا مخدومين', NOCLS.doc('students/k1').get());
  await no('حساب pending يقرا مخدومين فصله', PEND.doc('students/k1').get());
  await ok('S1 يضيف مخدوم في فصله', S1.doc('students/k3').set({ name: 'ج', classSection: 'c1' }));
  await no('S1 يضيف مخدوم في فصل تاني', S1.doc('students/k4').set({ name: 'د', classSection: 'c2' }));
  await no('S1 ينقل مخدوم لفصل مش بتاعه', S1.doc('students/k1').update({ classSection: 'c2' }));
  await no('S1 يمسح مخدوم', S1.doc('students/k1').delete());
  await ok('الأدمن يقرا أي مخدوم', ADM.doc('students/k2').get());

  console.log('== مجموعة بيبي كلاس / كي جي');
  await ok('خادم بيبي كلاس 1 يقرا مخدوم بيبي كلاس 2', BABY.doc('students/kb').get());
  await ok('خادم بيبي كلاس يقرا مخدوم لسه متقسمش', BABY.doc('students/knone').get());
  await no('خادم بيبي كلاس يقرا مخدوم فصل أولى', BABY.doc('students/k1').get());
  await no('خادم فصل أولى يقرا مخدوم لسه متقسمش', S1.doc('students/knone').get());

  console.log('== أولياء الأمور');
  await ok('خادم أولياء الأمور يمسح ولي أمر', PAR.doc('students/p1').delete());
  await no('خادم أولياء الأمور يمسح مخدوم عادي', PAR.doc('students/k1').delete());

  console.log('== الحضور والآيات');
  await ok('S1 يسجّل حضور في فصله', S1.doc('attendance/a2').set({ studentId: 'k1', classSection: 'c1' }));
  await no('S1 يسجّل حضور في فصل تاني', S1.doc('attendance/a3').set({ studentId: 'k2', classSection: 'c2' }));
  await no('S2 يقرا حضور فصل S1', S2.doc('attendance/a1').get());
  await ok('S1 يقرا آيات فصله', S1.doc('verses/v1').get());
  await no('S2 يقرا آيات فصل S1', S2.doc('verses/v1').get());

  console.log('== رسائل واتساب المحفوظة (messageTemplates)');
  await ok('الخادم يقرا الرسايل', S1.collection('messageTemplates').get());
  await no('حساب pending يقرا الرسايل', PEND.collection('messageTemplates').get());
  await ok('S1 يحفظ رسالة لفصله باسمه', S1.doc('messageTemplates/n1').set({ name: 'a', text: 'b', classSection: 'c1', createdBy: 'S1' }));
  await ok('S1 يحفظ رسالة عامة باسمه', S1.doc('messageTemplates/n2').set({ name: 'a', text: 'b', classSection: '', createdBy: 'S1' }));
  await no('S1 يحفظ رسالة من غير createdBy', S1.doc('messageTemplates/n3').set({ name: 'a', text: 'b', classSection: 'c1' }));
  await no('S1 يحفظ رسالة باسم حد تاني', S1.doc('messageTemplates/n4').set({ name: 'a', text: 'b', classSection: 'c1', createdBy: 'S2' }));
  await no('S1 يحفظ رسالة لفصل مش بتاعه', S1.doc('messageTemplates/n5').set({ name: 'a', text: 'b', classSection: 'c2', createdBy: 'S1' }));
  await no('S1 يعدّل رسالة حد تاني', S1.doc('messageTemplates/t2').update({ text: 'x2' }));
  await no('S1 يمسح رسالة حد تاني', S1.doc('messageTemplates/t2').delete());
  await no('S1 يمسح رسالة قديمة من غير صاحب', S1.doc('messageTemplates/tOld').delete());
  await ok('S1 يمسح رسالته', S1.doc('messageTemplates/t1').delete());
  await ok('مسؤول الفصل يمسح رسالة قديمة في فصله', SUP.doc('messageTemplates/tOld').delete());
  await ok('الأدمن يمسح أي رسالة', ADM.doc('messageTemplates/t2').delete());

  console.log('== فهرس الأسماء والسجل والإعدادات');
  await ok('الخادم يفتح اسم واحد في الفهرس', S1.doc('nameIndex/مخدوم1').get());
  await no('الخادم يعرض الفهرس كله', S1.collection('nameIndex').get());
  await no('حساب pending يفتح الفهرس', PEND.doc('nameIndex/مخدوم1').get());
  const e1 = n => ({ c: 'c1', l: '', n });
  await no('S1 يمسح اسم مخدوم فصل تاني من الفهرس', S1.doc('nameIndex/n_mix').set({ ids: { k1: e1('مخدوم 1') }, lastId: 'k2' }));
  await no('S1 يفضّي مستند في الفهرس', S1.doc('nameIndex/n_mix').set({ ids: {}, lastId: 'k1' }));
  await no('S1 ينقل مخدوم فصل تاني لفصله في الفهرس', S1.doc('nameIndex/n_mix').update({ 'ids.k2': e1('مخدوم 2'), lastId: 'k2' }));
  await no('S1 يغيّر أكتر من مخدوم في كتابة واحدة', S1.doc('nameIndex/n_mix').update({ 'ids.k1': e1('أ'), 'ids.k3': e1('ب'), lastId: 'k1' }));
  await no('S1 يكتب في الفهرس من غير lastId', S1.doc('nameIndex/n_mix').update({ 'ids.k1': e1('أ') }));
  await ok('S1 يعدّل مخدوم فصله في الفهرس (merge زي البرنامج)', S1.doc('nameIndex/n_mix').set({ ids: { k1: e1('مخدوم 1 جديد') }, lastId: 'k1' }, { merge: true }));
  await ok('S1 يشيل مخدوم فصله من الفهرس', S1.doc('nameIndex/n_mix').set({ ids: { k2: { c: 'c2', l: '', n: 'مخدوم 2' } }, lastId: 'k1' }));
  await ok('S1 يضيف اسم جديد للفهرس لمخدوم فصله', S1.doc('nameIndex/n_new1').set({ ids: { k1: e1('جديد') }, lastId: 'k1' }));
  await no('S1 يضيف اسم جديد من غير lastId', S1.doc('nameIndex/n_new2').set({ ids: { k1: e1('جديد') } }));
  await no('S1 يضيف مخدوم مش موجود للفهرس', S1.doc('nameIndex/n_new3').set({ ids: { kfake: e1('وهمي') }, lastId: 'kfake' }));
  await no('S1 يضيف مخدومين في مستند جديد', S1.doc('nameIndex/n_new4').set({ ids: { k1: e1('أ'), k3: e1('ب') }, lastId: 'k1' }));
  await no('S1 يضيف مخدوم فصل تاني للفهرس', S1.doc('nameIndex/n_new5').set({ ids: { k2: { c: 'c2', l: '', n: 'مخدوم 2' } }, lastId: 'k2' }));
  await no('S1 يضيف حقول زيادة في الفهرس', S1.doc('nameIndex/n_new6').set({ ids: { k1: { c: 'c1', l: '', n: 'x', z: 1 } }, lastId: 'k1' }));
  await no('حساب pending يكتب في الفهرس', PEND.doc('nameIndex/n_new7').set({ ids: { k1: e1('x') }, lastId: 'k1' }));
  await no('S1 يمسح مستند من الفهرس', S1.doc('nameIndex/مخدوم1').delete());
  await ok('الأدمن يكتب مستند الفهرس كامل', ADM.doc('nameIndex/n_adm').set({ ids: { k1: e1('x'), k2: { c: 'c2', l: '', n: 'y' } } }));
  await ok('S1 يكتب في السجل باسمه', S1.doc('activityLog/l2').set({ uid: 'S1', action: 'x' }));
  await no('S1 يكتب في السجل باسم حد تاني', S1.doc('activityLog/l3').set({ uid: 'S2', action: 'x' }));
  await no('S1 يقرا السجل', S1.doc('activityLog/l1').get());
  await ok('S1 يزوّد عدّاد المخدومين', S1.doc('config/meta').update({ studentsRev: 2 }));
  await no('S1 يرجّع عدّاد المخدومين لورا', S1.doc('config/meta').update({ studentsRev: 1 }));
  await no('S1 ينطّ بعدّاد المخدومين', S1.doc('config/meta').update({ studentsRev: 50 }));
  await no('S1 يحط classFieldMig = false', S1.doc('config/meta').update({ classFieldMig: false }));
  await no('S1 يغيّر مجموعة بيبي/كي جي', S1.doc('config/classGroups').update({ babyKg: ['c1'] }));
  await ok('S1 يسجّل وقت استخدامه', S1.doc('usage/S1_2026-12-12').set({ uid: 'S1', day: '2026-12-12', ms: 1 }));
  await no('S1 يسجّل وقت استخدام حد تاني', S1.doc('usage/S2_2026-12-12').set({ uid: 'S2', day: '2026-12-12', ms: 1 }));
  await no('أي collection مش معروفة ممنوعة', ADM.doc('random/x').set({ a: 1 }));

  await env.cleanup();
  console.log(`\n${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
