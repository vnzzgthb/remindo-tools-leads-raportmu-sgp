const { loadData, saveData } = require('./server.cjs');
const { sendWhatsAppMessage, isConnected } = require('./wa-service.cjs');

// Check and send overdue bills
async function checkOverdueBills() {
  const data = loadData();
  const now = new Date();
  const overdueBills = [];

  // Find active bills with due dates in the past
  for (const bill of data.bills) {
    if (!bill.active) continue;

    const dueDate = new Date(bill.dueDate);
    if (dueDate < now && bill.status !== 'sent') {
      overdueBills.push(bill);
    }
  }

  // Send messages for overdue bills
  for (const bill of overdueBills) {
    const customer = data.customers.find(c => c.id === bill.customerId);
    if (!customer) continue;

    const message = bill.template
      .replace('{nama}', customer.name)
      .replace('{nominal}', customer.amount)
      .replace('{jatuh_tempo}', bill.dueDate);

    try {
      await sendWhatsAppMessage(customer.phone, message);
      
      // Update bill status
      bill.status = 'sent';
      bill.sentAt = new Date().toISOString();
      saveData(data);
      
      console.log(`✅ Tagihan kirim ke ${customer.name} (${customer.phone})`);
    } catch (err) {
      console.error(`❌ Gagal kirim tagihan ke ${customer.name}: ${err.message}`);
    }
  }
}

// Schedule the check every hour
cron.schedule('0 * * * *', checkOverdueBills, {
  timezone: "Asia/Jakarta"
});

console.log("Cron job scheduled for hourly bill checks");