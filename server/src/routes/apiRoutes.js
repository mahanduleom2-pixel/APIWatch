const express = require("express");
const authenticate = require("../middleware/authenticate");
const {
  createApi,
  deleteApi,
  getApi,
  listApis,
  updateApi,
} = require("../controllers/apiController");
const { checkApi } = require("../controllers/monitoringController");

const router = express.Router();

router.use(authenticate);
router.post("/:id/check", checkApi);
router.post("/", createApi);
router.get("/", listApis);
router.get("/:id", getApi);
router.put("/:id", updateApi);
router.delete("/:id", deleteApi);

module.exports = router;
