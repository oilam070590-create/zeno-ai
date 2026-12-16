require('dotenv').config();

const { getPlanById, setUserPlan } = require('./db');
const [identifier, planId] = process.argv.slice(2);

if (!identifier || !planId || !getPlanById(planId)) {
  console.error('Usage: node activate-plan.js <username-or-email> <free|plus|pro|ultra>');
  process.exitCode = 1;
} else {
  try {
    const user = setUserPlan(identifier, planId);
    console.log(`Updated ${user.username} to ${user.plan} (${user.credits} credits).`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
