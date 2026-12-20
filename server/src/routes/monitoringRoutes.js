const express = require("express");
const authenticate = require("../middleware/authenticate");
const { getHistory } = require("../controllers/monitoringHistoryController");

const router = express.Router();

router.use(authenticate);
router.get("/history", getHistory);

module.exports = router;
