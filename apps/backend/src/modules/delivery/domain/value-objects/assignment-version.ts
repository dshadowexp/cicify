export class AssignmentVersion {
    public readonly value: number;

    private constructor(value: number) {
        this.value = value;
    }

    static create(value = 0): AssignmentVersion {
        if (!Number.isSafeInteger(value) || value < 0) {
            throw new Error("Invalid assignment version");
        }

        return new AssignmentVersion(value);
    }

    next(): AssignmentVersion {
        if (this.value === Number.MAX_SAFE_INTEGER) {
            throw new Error("Assignment version exhausted");
        }

        return new AssignmentVersion(this.value + 1);
    }

    equals(other: AssignmentVersion): boolean {
        return this.value === other.value;
    }
}