import assert from "node:assert/strict";
import test from "node:test";
import { buildPhoneOtpMessage } from "../src/services/phoneOtpService";

const designatedPhone = "0500000001";

test("personalizes login OTP only for the designated doctor account", () => {
  const message = buildPhoneOtpMessage(
    "+966 50 000 0001",
    "login",
    "4827",
    designatedPhone,
  );

  assert.match(message, /مرحبًا دكتورة هنا/);
  assert.match(message, /رمز الدخول إلى مساحتكِ الخاصة/);
  assert.match(message, /4827/);
  assert.match(message, /لا تشاركيه مع أحد/);
});

test("personalizes sign-up for the designated account and keeps other accounts generic", () => {
  const otherAccount = buildPhoneOtpMessage(
    "0500000002",
    "login",
    "4827",
    designatedPhone,
  );
  const signup = buildPhoneOtpMessage(
    designatedPhone,
    "signup",
    "4827",
    designatedPhone,
  );

  assert.equal(otherAccount, "رمز التحقق في منصة قدراتك هو: 4827\nصالح لمدة 10 دقائق");
  assert.doesNotMatch(otherAccount, /دكتورة هنا/);
  assert.match(signup, /مرحبًا دكتورة هنا/);
});
