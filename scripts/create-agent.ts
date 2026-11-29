/** Usage: npm run agent:create -- email@example.com "Full Name" "password (12+ chars)" */
import { createAgent } from "@/lib/agents";

const [email, name, password] = process.argv.slice(2);
if (!email || !name || !password) {
  console.error('Usage: npm run agent:create -- email@example.com "Full Name" "password"');
  process.exit(1);
}
await createAgent(email, name, password);
console.log(`Agent ${email} is ready. Sign in at /agent/login`);
process.exit(0);
