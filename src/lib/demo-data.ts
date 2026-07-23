export const demoBoard = {
  organization: { name: "Acme Studio", subtitle: "Software team" },
  project: { id: "demo-project", key: "TL", name: "Trackline", description: "Plan, prioritize, and ship the next version of Trackline." },
  sprint: { name: "Checkout foundations", number: 8, endsLabel: "Ends Jul 28", completedPoints: 8, totalPoints: 28 },
  members: [
    { id: "mc", name: "Maya Chen", initials: "MC", color: "purple" },
    { id: "lh", name: "Liam Hart", initials: "LH", color: "blue" },
    { id: "nr", name: "Nora Reed", initials: "NR", color: "green" },
    { id: "od", name: "Owen Diaz", initials: "OD", color: "orange" },
  ],
  columns: [
    { id: "BACKLOG", name: "Backlog", color: "gray" },
    { id: "IN_PROGRESS", name: "In progress", color: "purple" },
    { id: "IN_REVIEW", name: "In review", color: "amber" },
    { id: "DONE", name: "Done", color: "green" },
  ],
  issues: [
    { id: "18", key: "TL-18", title: "Add email receipt after checkout", description: "Send a branded receipt after a successful payment.", status: "BACKLOG", points: 3, assignee: "MC", type: "STORY", priority: "MEDIUM", comments: 2, testCases: [] },
    { id: "21", key: "TL-21", title: "Improve empty states", description: "Guide new users when boards and filters have no results.", status: "BACKLOG", points: 2, assignee: "LH", type: "TASK", priority: "LOW", comments: 0, testCases: [] },
    { id: "24", key: "TL-24", title: "Build PayPal checkout flow", description: "Create and capture PayPal orders from the checkout page.", status: "IN_PROGRESS", points: 8, assignee: "NR", type: "STORY", priority: "HIGH", comments: 6, testCases: [{ id: "tc-24-1", title: "Complete a PayPal payment", preconditions: "Buyer has a valid PayPal sandbox account", steps: ["Open checkout", "Choose PayPal", "Approve the payment"], expectedResult: "Order is created and confirmation is displayed", status: "READY" }] },
    { id: "25", key: "TL-25", title: "Fix discount calculation", description: "Percentage discounts are applied twice when a coupon is edited.", status: "IN_PROGRESS", points: 5, assignee: "OD", type: "BUG", priority: "HIGH", comments: 4, testCases: [{ id: "tc-25-1", title: "Edited coupon applies once", preconditions: "A 10% coupon exists", steps: ["Apply coupon", "Edit cart quantity", "Recalculate total"], expectedResult: "The discount remains exactly 10%", status: "FAILED" }] },
    { id: "27", key: "TL-27", title: "Add loading state to payment button", description: "Prevent duplicate submissions while payment is processing.", status: "IN_REVIEW", points: 2, assignee: "MC", type: "TASK", priority: "HIGH", comments: 3, testCases: [] },
    { id: "12", key: "TL-12", title: "Create customer profile page", description: "Customers can view their profile and recent orders.", status: "DONE", points: 5, assignee: "LH", type: "STORY", priority: "MEDIUM", comments: 5, testCases: [{ id: "tc-12-1", title: "Customer views order history", preconditions: "Customer has previous orders", steps: ["Sign in", "Open profile", "Open order history"], expectedResult: "The customer's orders appear newest first", status: "PASSED" }] },
    { id: "14", key: "TL-14", title: "Set up payment database tables", description: "Persist providers, transactions and refund records.", status: "DONE", points: 3, assignee: "NR", type: "TASK", priority: "HIGH", comments: 1, testCases: [] },
  ],
} as const;
