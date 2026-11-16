export class DevCycleError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = "INVALID_DEV_CYCLE_INPUT") {
    super(message);
    this.name = "DevCycleError";
    this.status = status;
    this.code = code;
  }
}
