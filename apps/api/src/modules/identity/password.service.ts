import { Injectable } from "@nestjs/common";
import { hash, verify } from "argon2";

@Injectable()
export class PasswordService {
  // Computed once; lets an unknown-email login spend the same time as a wrong password
  private readonly dummyHash = hash("timing-equalizer-not-a-real-password");

  // argon2id with library defaults (m=64 MiB, t=3, p=4) and a random salt per hash
  hash(password: string): Promise<string> {
    return hash(password);
  }

  // Pass null when the user does not exist: still runs a full verify, then returns false
  async verify(passwordHash: string | null, password: string): Promise<boolean> {
    if (passwordHash === null) {
      await verify(await this.dummyHash, password);
      return false;
    }
    return verify(passwordHash, password);
  }
}
