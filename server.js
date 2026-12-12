import express from 'express';
import fileUpload from 'express-fileupload';
import cors from 'cors';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import cron from 'node-cron';
import XLSX from 'xlsx';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

// Import WhatsApp service
import { initWhatsApp, sendMessage as sendWAMessage, isConnected, getQRCode } from './wa-service.js';

// Data store
const DATA_FILE = join(__dirname, 'data.json');

function getDefaultData() {
  return {
    customers: [],
    messages: [],
    bills: [],
    settings: {
      messageDelay: 1000,
      retryCount: 3
    }
  };
}

function loadData() {
  if (existsSync(DATA_FILE)) {
    return JSON.parse(readFileSync(DATA_FILE, 'utf8'));
  }
  return getDefaultData();
}

function saveData(data) {
  writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// Initialize data
if (!existsSync(DATA_FILE)) {
  saveData(getDefaultData());
}

// Initialize WhatsApp service
let whatsappClient = null;

async function initializeWhatsApp() {
  try {
    whatsappClient = await initWhatsApp();
    console.log('✅ WhatsApp service initialized');
    return true;
  } catch (err) {
    console.error('❌ Failed to initialize WhatsApp:', err.message);
    return false;
  }
}

// Routes
app.get('/api/status', (req, res) => {
  res.json({ 
    status: 'running', 
    timestamp: new Date(),
    whatsapp: isConnected()
  });
});

// Upload Excel data
app.post('/api/upload-excel', (req, res) => {
  try {
    if (!req.files || !req.files.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const file = req.files.file;
    const workbook = XLSX.read(file.data, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(sheet);

    const customers = data.map((row, idx) => ({
      id: idx + 1,
      name: row.Nama || row.nama || '',
      phone: String(row.Nomor || row.nomor || row.Phone || '').replace(/\D/g, ''),
      amount: row.Nominal || row.nominal || 0,
      dueDate: row['Jatuh Tempo'] || row['jatuh tempo'] || row.DueDate || '',
      status: 'pending',
      createdAt: new Date().toISOString()
    })).filter(c => c.phone && c.name);

    const data_store = loadData();
    data_store.customers = customers;
    saveData(data_store);

    res.json({ 
      success: true, 
      count: customers.length,
      customers 
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get customers
app.get('/api/customers', (req, res) => {
  const data = loadData();
  res.json(data.customers);
});

// Send manual message
app.post('/api/send-message', (req, res) => {
  try {
    const { customerId, message } = req.body;
    const data = loadData();
    const customer = data.customers.find(c => c.id == customerId);

    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    // Log message
    data.messages.push({
      id: Date.now(),
      customerId,
      customerName: customer.name,
      phone: customer.phone,
      message,
      status: 'pending',
      sentAt: new Date().toISOString()
    });
    saveData(data);

    res.json({ 
      success: true, 
      message: `Message queued for ${customer.name}`,
      phone: customer.phone
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Send bulk messages
app.post('/api/send-bulk', (req, res) => {
  try {
    const { template, customerIds } = req.body;
    const data = loadData();

    const messages = customerIds.map(id => {
      const customer = data.customers.find(c => c.id == id);
      if (!customer) return null;

      const msg = template
        .replace('{nama}', customer.name)
        .replace('{nominal}', customer.amount)
        .replace('{jatuh_tempo}', customer.dueDate);

      return {
        id: Date.now() + Math.random(),
        customerId: id,
        customerName: customer.name,
        phone: customer.phone,
        message: msg,
        status: 'pending',
        sentAt: new Date().toISOString()
      };
    }).filter(Boolean);

    data.messages.push(...messages);
    saveData(data);

    res.json({ 
      success: true, 
      count: messages.length,
      messages
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get messages
app.get('/api/messages', (req, res) => {
  const data = loadData();
  res.json(data.messages.slice(-100));
});

// Schedule bill reminder
app.post('/api/schedule-bill', (req, res) => {
  try {
    const { customerId, cronExpression, template } = req.body;
    const data = loadData();
    const customer = data.customers.find(c => c.id == customerId);

    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    data.bills.push({
      id: Date.now(),
      customerId,
      customerName: customer.name,
      phone: customer.phone,
      template,
      cronExpression,
      active: true,
      createdAt: new Date().toISOString()
    });
    saveData(data);

    res.json({ success: true, bill: data.bills[data.bills.length - 1] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get bills
app.get('/api/bills', (req, res) => {
  const data = loadData();
  res.json(data.bills);
});

// API endpoint to get QR code
app.get('/api/qr-code', (req, res) => {
  const qr = getQRCode();
  if (qr) {
    res.json({ qrImage: `data:image/png;base64,${qr}` });
  } else {
    res.status(503).json({ error: 'WhatsApp not ready' });
  }
});

// API endpoint to send message via WhatsApp
app.post('/api/send-whatsapp', async (req, res) => {
  try {
    const { phone, message } = req.body;
    
    if (!phone || !message) {
      return res.status(400).json({ error: 'Phone and message required' });
    }

    // Use existing sendMessage endpoint for consistency
    const customer = loadData().customers.find(c => c.phone === phone);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const success = await sendWAMessage(phone, message);
    
    if (success) {
      res.json({ success: true, message: 'Message sent via WhatsApp' });
    } else {
      res.status(500).json({ error: 'Failed to send message' });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Cron job for bill reminders
cron.schedule('0 * * * *', async () => {
  try {
    await checkOverdueBills();
  } catch (err) {
    console.error('❌ Cron job error:', err.message);
  }
}, {
  timezone: "Asia/Jakarta"
});

console.log('Server starting...');
initializeWhatsApp().then(() => {
  console.log('WhatsApp service ready');
  app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
});