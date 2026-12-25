import awashBankPng from "../assets/banks/awash-bank.png";
import cbeBirrPng from "../assets/banks/cbe-birr.png";
import mpesaPng from "../assets/banks/mpesa.png";
import telebirrPng from "../assets/banks/telebirr.png";

export function TelebirrLogo() {
  return (
    <img
      src={telebirrPng}
      alt="Telebirr"
      className="h-9 w-auto object-contain"
    />
  );
}

export function CbeBirrLogo() {
  return (
    <img
      src={cbeBirrPng}
      alt="CBE Birr"
      className="h-9 w-auto object-contain"
    />
  );
}

export function MPesaLogo() {
  return (
    <img
      src={mpesaPng}
      alt="M-Pesa"
      className="h-9 w-auto object-contain"
    />
  );
}

export function AwashBankLogo() {
  return (
    <img
      src={awashBankPng}
      alt="Awash Bank"
      className="h-9 w-auto object-contain"
    />
  );
}
