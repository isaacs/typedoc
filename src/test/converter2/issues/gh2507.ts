export interface Value {
    values: Value[];
}

export function fromPartial<I extends Exact<Value, I>>(object: I): void {
    throw 1;
}

export type Exact<P, I extends P> = P extends P ?
        & P
        & {
            // @ts-expect-error TypeScript 7 does not let K index I here.
            [K in keyof P]: Exact<P[K], I[K]>;
        } :
    never;
