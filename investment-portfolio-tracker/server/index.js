// server/index.js
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const app = express();
app.use(cors());
app.use(express.json());

// MongoDB Connection - Create this user in MongoDB Atlas first
// Go to MongoDB Atlas → Database Access → Add New User
// Username: portfolio_user
// Password: portfolio123
// Role: Atlas admin
const MONGODB_URI = 'mongodb+srv://portfolio_user:portfolio123@cluster0.jmp7yh8.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0';

console.log('Connecting to MongoDB...');

mongoose.connect(MONGODB_URI)
    .then(() => {
        console.log('✅ MongoDB connected successfully');
        const db = mongoose.connection.db;
        db.createCollection('users').catch(() => {});
        db.createCollection('investments').catch(() => {});
    })
    .catch(err => console.error('❌ MongoDB error:', err.message));

// User Schema
const userSchema = new mongoose.Schema({
    name: String,
    email: { type: String, unique: true },
    password: String,
    createdAt: { type: Date, default: Date.now }
});

// Investment Schema
const investmentSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: String,
    type: String,
    quantity: Number,
    purchasePrice: Number,
    currentPrice: Number,
    purchaseDate: Date,
    createdAt: { type: Date, default: Date.now }
});

const User = mongoose.model('User', userSchema);
const Investment = mongoose.model('Investment', investmentSchema);

// Auth Middleware
const auth = (req, res, next) => {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ success: false, message: 'No token' });
    try {
        req.userId = jwt.verify(token, 'secret').userId;
        next();
    } catch {
        res.status(401).json({ success: false, message: 'Invalid token' });
    }
};

// Register
app.post('/api/auth/register', async (req, res) => {
    try {
        const { name, email, password } = req.body;
        console.log('📝 Registering:', email);
        
        const existing = await User.findOne({ email });
        if (existing) return res.status(400).json({ success: false, message: 'User exists' });
        
        const hashed = await bcrypt.hash(password, 10);
        const user = new User({ name, email, password: hashed });
        await user.save();
        
        const token = jwt.sign({ userId: user._id }, 'secret', { expiresIn: '7d' });
        res.json({ success: true, token, user: { id: user._id, name, email } });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Login
app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        console.log('🔑 Login:', email);
        
        const user = await User.findOne({ email });
        if (!user) return res.status(400).json({ success: false, message: 'Invalid credentials' });
        
        const match = await bcrypt.compare(password, user.password);
        if (!match) return res.status(400).json({ success: false, message: 'Invalid credentials' });
        
        const token = jwt.sign({ userId: user._id }, 'secret', { expiresIn: '7d' });
        res.json({ success: true, token, user: { id: user._id, name: user.name, email } });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.get('/api/auth/me', auth, async (req, res) => {
    const user = await User.findById(req.userId).select('-password');
    res.json({ success: true, user });
});

// Investments
app.get('/api/investments', auth, async (req, res) => {
    const investments = await Investment.find({ user: req.userId }).sort({ createdAt: -1 });
    res.json({ success: true, data: investments });
});

app.post('/api/investments', auth, async (req, res) => {
    const inv = new Investment({ ...req.body, user: req.userId, purchaseDate: req.body.purchaseDate || new Date() });
    await inv.save();
    res.json({ success: true, data: inv });
});

app.put('/api/investments/:id', auth, async (req, res) => {
    const inv = await Investment.findOne({ _id: req.params.id, user: req.userId });
    if (!inv) return res.status(404).json({ success: false });
    Object.assign(inv, req.body);
    await inv.save();
    res.json({ success: true, data: inv });
});

app.delete('/api/investments/:id', auth, async (req, res) => {
    await Investment.findOneAndDelete({ _id: req.params.id, user: req.userId });
    res.json({ success: true });
});

app.get('/api/investments/summary/stats', auth, async (req, res) => {
    const investments = await Investment.find({ user: req.userId });
    let total = 0, current = 0;
    investments.forEach(i => {
        total += i.quantity * i.purchasePrice;
        current += i.quantity * i.currentPrice;
    });
    res.json({
        success: true,
        data: {
            totalInvestment: total,
            currentValue: current,
            totalProfitLoss: current - total,
            profitLossPercentage: total ? ((current - total) / total) * 100 : 0,
            totalInvestments: investments.length
        }
    });
});

app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' });
});

// Start server on port 5007
const PORT = 5007;
app.listen(PORT, () => {
    console.log(`\n🚀 Server running on http://localhost:${PORT}`);
    console.log(`📡 Health: http://localhost:${PORT}/api/health`);
    console.log(`🔐 Register: POST http://localhost:${PORT}/api/auth/register`);
    console.log(`🔑 Login: POST http://localhost:${PORT}/api/auth/login\n`);
});