const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("./models/User");
const crypto = require("crypto");
const Block = require("./models/Block");
const PendingTransaction = require("./models/Mempool");
const { v4: uuidv4 } = require("uuid");
const app = express();
app.use(express.json());
app.use(express.static("public"));

mongoose.connect("mongodb://127.0.0.1:27017/ledger");

mongoose.connection.once("open", async () => {
    console.log("MongoDB Connected");
    await createGenesisBlock();
});

function generateAccountNumber() {
    return Math.floor(10000 + Math.random() * 90000).toString();
}
app.post("/register", async (req, res) => {
    const { generateKeyPairSync } = require("crypto");
    const { username, password, initialAmount } = req.body;

    try {
        const hashedPassword = await bcrypt.hash(password, 10);

        let accountNumber;
        let exists = true;

        while (exists) {
            accountNumber = generateAccountNumber();
            exists = await User.findOne({ accountNumber });
        }

        const { generateKeyPairSync } = require("crypto");

const { publicKey, privateKey } = generateKeyPairSync("ec", {
    namedCurve: "secp256k1", // 🔥 same as Bitcoin
});

const user = new User({
    username,
    password: hashedPassword,
    accountNumber,
    balance: initialAmount || 0,
    publicKey: publicKey.export({ type: "pkcs1", format: "pem" }),
    privateKey: privateKey.export({ type: "pkcs1", format: "pem" })
});

        await user.save();

        res.json({ message: "User registered", accountNumber });

    } catch (err) {
        res.status(400).json({ error: "Username already exists" });
    }
});
app.post("/login", async (req, res) => {
    const { accountNumber, password } = req.body;

    const user = await User.findOne({ accountNumber });

    if (!user) {
        return res.status(400).json({ error: "Account not found" });
    }

    const valid = await bcrypt.compare(password, user.password);

    if (!valid) {
        return res.status(400).json({ error: "Invalid password" });
    }

    res.json({
        message: "Login successful",
        username: user.username,
        balance: user.balance
    });
});
app.get("/balance/:acc", async (req, res) => {
    const user = await User.findOne({ accountNumber: req.params.acc });
    if (!user) return res.status(400).json({ error: "User not found" });

    res.json({ balance: user.balance });
});
app.post("/deposit", async (req, res) => {
    const { accountNumber, amount } = req.body;

    if (amount <= 0)
        return res.status(400).json({ error: "Invalid amount" });

    const user = await User.findOne({ accountNumber });
    if (!user)
        return res.status(400).json({ error: "User not found" });

    user.balance += Number(amount);
    await user.save();

    res.json({ message: "Deposit successful" });
});
app.post("/withdraw", async (req, res) => {
    const { accountNumber, amount } = req.body;

    if (amount <= 0)
        return res.status(400).json({ error: "Invalid amount" });

    const user = await User.findOne({ accountNumber });
    if (!user)
        return res.status(400).json({ error: "User not found" });

    if (user.balance < amount)
        return res.status(400).json({ error: "Insufficient balance" });

    user.balance -= Number(amount);
    await user.save();

    res.json({ message: "Withdraw successful" });
});

app.post("/send", async (req, res) => {
    const { from, to, amount, type } = req.body;

    if (type !== "SEND")
        return res.status(400).json({ error: "Invalid transaction type" });

    if (!from || !to)
        return res.status(400).json({ error: "Account numbers required" });

    if (!/^\d{5}$/.test(from) || !/^\d{5}$/.test(to))
        return res.status(400).json({ error: "Invalid account format" });

    const numericAmount = Number(amount);

    if (!numericAmount || numericAmount <= 0)
        return res.status(400).json({ error: "Invalid amount" });

    if (from === to)
        return res.status(400).json({ error: "Cannot send to yourself" });

    const sender = await User.findOne({ accountNumber: from });

if (!sender)
    return res.status(400).json({ error: "Sender not found" });
    // 🔐 Create message
const message = JSON.stringify({
    from,
    to,
    amount: numericAmount
});

// 🔐 Sign transaction
const sign = crypto.createSign("SHA256");
sign.update(message);
sign.end();

const signature = sign.sign(sender.privateKey, "hex");

// 🔐 Verify signature
const verify = crypto.createVerify("SHA256");
verify.update(message);
verify.end();

const isValid = verify.verify(sender.publicKey, signature, "hex");

if (!isValid) {
    return res.status(400).json({ error: "Signature verification failed" });
}
    const receiver = await User.findOne({ accountNumber: to });

    if (!sender)
        return res.status(400).json({ error: "Sender not found" });

    if (!receiver)
        return res.status(400).json({ error: "Receiver not found" });

    if (sender.balance < numericAmount)
        return res.status(400).json({ error: "Insufficient balance" });

const transaction = new PendingTransaction({
    txId: uuidv4(),
    type: "SEND",
    from,
    to,
    amount: numericAmount,
    timestamp: new Date(),
    signature
});
    await transaction.save();

    res.json({
    message: "Transaction added to mempool",
    txId: transaction.txId
});
});

app.get("/mempool/:acc", async (req, res) => {
    const acc = req.params.acc;

    const txs = await PendingTransaction.find({
        $or: [{ from: acc }, { to: acc }]
    });

    res.json(txs);
});

function calculateHash(index, timestamp, transactions, previousHash) {
    return crypto
        .createHash("sha256")
        .update(
            index +
            timestamp +
            JSON.stringify(transactions) +
            previousHash
        )
        .digest("hex");
}

async function createGenesisBlock() {
    const existing = await Block.findOne({ index: 0 });

    if (!existing) {
        const timestamp = new Date();

        const genesisHash = calculateHash(
            0,
            timestamp,
            [],
            "0"
        );

        const genesisBlock = new Block({
            index: 0,
            timestamp: timestamp,
            transactions: [],
            previousHash: "0",
            hash: genesisHash
        });

        await genesisBlock.save();
        console.log("Genesis Block Created");
    } else {
        console.log("Genesis Block Already Exists");
    }
}

async function mineBlockAutomatically() {

    const transactions = await PendingTransaction.find()
        .sort({ timestamp: 1 })
        .limit(3);

    if (transactions.length === 0) return;

    const lastBlock = await Block.findOne().sort({ index: -1 });

    const newIndex = lastBlock.index + 1;
    const previousHash = lastBlock.hash;
    const timestamp = new Date();

    let validTransactions = [];

    for (let tx of transactions) {

        const sender = await User.findOne({ accountNumber: tx.from });
        const receiver = await User.findOne({ accountNumber: tx.to });

        if (!sender || !receiver) continue;

        const message = JSON.stringify({
            from: tx.from,
            to: tx.to,
            amount: tx.amount
        });

        const verify = crypto.createVerify("SHA256");
        verify.update(message);
        verify.end();

        const isValid = verify.verify(sender.publicKey, tx.signature, "hex");

        if (!isValid) {
            console.log("Invalid tx skipped:", tx.txId);
            continue;
        }

        validTransactions.push(tx);

        sender.balance -= tx.amount;
        receiver.balance += tx.amount;

        await sender.save();
        await receiver.save();
    }

    if (validTransactions.length === 0) return;

    const newHash = calculateHash(
        newIndex,
        timestamp,
        validTransactions,
        previousHash
    );

    const newBlock = new Block({
        index: newIndex,
        timestamp,
        transactions: validTransactions,
        previousHash,
        hash: newHash
    });

    await newBlock.save();

    await PendingTransaction.deleteMany({
        txId: { $in: validTransactions.map(tx => tx.txId) }
    });

    console.log("Auto block mined at", new Date().toLocaleTimeString());
}

setInterval(async () => {
    try {
        await mineBlockAutomatically();
    } catch (err) {
        console.error("Mining error:", err);
    }
}, 10000);

async function validateChain() {

    const blocks = await Block.find().sort({ index: 1 });

    if (blocks.length === 0) {
        return { valid: false, message: "No blocks found" };
    }

    // Validate Genesis Block
    const genesis = blocks[0];

    if (genesis.index !== 0 || genesis.previousHash !== "0") {
        return { valid: false, message: "Invalid Genesis Block" };
    }

    const recalculatedGenesisHash = calculateHash(
        genesis.index,
        genesis.timestamp,
        genesis.transactions,
        genesis.previousHash
    );

    if (recalculatedGenesisHash !== genesis.hash) {
        return { valid: false, message: "Genesis hash mismatch" };
    }

    // Validate Rest of Chain
    for (let i = 1; i < blocks.length; i++) {

        const current = blocks[i];
        const previous = blocks[i - 1];

        // Check hash linkage
        if (current.previousHash !== previous.hash) {
            return {
                valid: false,
                message: `Broken chain at block ${current.index}`
            };
        }

        // Recalculate current hash
        const recalculatedHash = calculateHash(
            current.index,
            current.timestamp,
            current.transactions,
            current.previousHash
        );

        if (recalculatedHash !== current.hash) {
            return {
                valid: false,
                message: `Hash mismatch at block ${current.index}`
            };
        }
    }

    return { valid: true, message: "Blockchain is valid" };
}

app.get("/validate", async (req, res) => {

    const result = await validateChain();

    res.json(result);
});

app.get("/chaininfo", async (req, res) => {

    const blocks = await Block.find().sort({ index: 1 });

    if (blocks.length === 0) {
        return res.json({
            length: 0,
            lastHash: null
        });
    }

    const lastBlock = blocks[blocks.length - 1];

    res.json({
        length: blocks.length,
        lastHash: lastBlock.hash
    });
});

app.get("/transaction/:txId", async (req, res) => {

    const txId = req.params.txId;
    const chainStatus = await validateChain();
    if (!chainStatus.valid) {
        return res.json({
            found: false,
            message: "Blockchain integrity compromised. Verification aborted."
        });
    }
    const blocks = await Block.find();
    for (let block of blocks) {
        const found = block.transactions.find(tx => tx.txId === txId);

        if (found) {
            return res.json({
                found: true,
                blockIndex: block.index,
                transaction: found
            });
        }
    }

    return res.json({
        found: false,
        message: "Transaction not found in blockchain"
    });
});

app.get("/confirmed/:acc", async (req, res) => {

    const acc = req.params.acc;
    const blocks = await Block.find().sort({ index: -1 });

    let confirmed = [];

    for (let block of blocks) {
        for (let tx of block.transactions) {
            if (tx.from === acc || tx.to === acc) {
                confirmed.push({
                    ...tx,
                    blockIndex: block.index,
                    blockTimestamp: block.timestamp
                });
            }
        }
    }

    res.json(confirmed);
});

app.listen(3000, () => {
    console.log("Server running on port 3000");
});

app.get("/blocks", async (req, res) => {
    const blocks = await Block.find().sort({ index: 1 });
    res.json(blocks);
});