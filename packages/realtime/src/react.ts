import { useEffect, useRef, useState } from 'react';
import { RealtimeClient } from './client.ts';
import type { Payload } from './events.ts';

export function useRealtime(make: () => RealtimeClient) {
    const ref = useRef<RealtimeClient>(null);
    if (!ref.current) ref.current = make();
    useEffect(() => { ref.current!.connect(); return () => ref.current!.close(); }, []);
    return ref.current;
}

export function useOrderLocation(client: RealtimeClient, orderId: string) {
    const [loc, setLoc] = useState<Payload<'order:location'> | null>(null);
    useEffect(() => {
        const off = client.on('order:location', (d) => d.orderId === orderId && setLoc(d));
        const unsub = client.subscribeOrder(orderId);
        return () => { off(); unsub(); };
    }, [client, orderId]);
    return loc;
}