const { setUserPlan, PLANS } = require('./db');

const [, , identifier, planId] = process.argv;

if (!identifier || !planId || !PLANS[planId]) {
  console.log('Foydalanish: node activate-plan.js <username_yoki_email> <free|plus|pro|ultra>');
  process.exit(1);
}

try {
  const user = setUserPlan(identifier, planId);
  console.log(`Muvaffaqiyatli yangilandi: ${user.username} (${user.email}) -> ${user.plan.toUpperCase()} (${user.credits} kredit)`);
} catch (err) {
  console.error('Xatolik:', err.message);
  process.exit(1);
}
// 