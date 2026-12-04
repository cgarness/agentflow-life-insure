import { useState, type PropsWithChildren } from 'react';
import { ContactFromNumberControl } from '@/components/contacts/ContactFromNumberControl';
import { ContactNumberControl } from '@/components/contacts/ContactNumberControl';
import { ConversationHistory } from '@/components/dialer/ConversationHistory';
import { DialerSmsComposer } from '@/components/dialer/DialerSmsComposer';
import { ContactCallerRoutingContext, type ContactCallerRouting } from '@/contexts/ContactCallerRoutingContext';
import { useContactFromNumber } from '@/hooks/useContactFromNumber';
import { useContactNumberAffinity } from '@/hooks/useContactNumberAffinity';

// These are the two agency lines inserted by fixtures.sql in the isolated database.
const inventory = [
  { agencyNumberId: '40000000-0000-4000-8000-000000000001', number: '+12025551111', label: 'Primary test line' },
  { agencyNumberId: '40000000-0000-4000-8000-000000000002', number: '+12025552222', label: 'Alternate test line' },
];
const fixtureRouting: ContactCallerRouting = {
  resolveContactLocalCaller: async (_phone, eligible) => eligible.find(number => number === inventory[0].number) ?? '',
  getContactCallerRole: (id, number) => inventory.some(row => row.agencyNumberId === id && row.number === number) ? 'agency' : null,
};

export function FixtureRoutingProvider({children}: PropsWithChildren) {
  return <ContactCallerRoutingContext.Provider value={fixtureRouting}>{children}</ContactCallerRoutingContext.Provider>;
}

export function DialerNumberBrowserFixture({contactId, phone}: {contactId: string; phone: string}) {
  const [text, setText] = useState('');
  const [channel, setChannel] = useState<'sms' | 'email'>('sms');
  const numbers = useContactNumberAffinity(contactId, 'lead', undefined, phone);
  const from = useContactFromNumber({
    model: numbers, phone, legacyNumber: '', canAssign: true, visitKey: contactId,
    campaign: {groupId: null, localPresenceEnabled: true},
  });
  return <main className="mx-auto grid min-h-96 max-w-5xl gap-3 p-3 md:grid-cols-[16rem_1fr]">
    <aside aria-label="Lead details"><h1>Synthetic Lead</h1>
      <ContactNumberControl variant="details" model={numbers} assignedPreview={from.preview}
        dialerManagement={{visitKey: contactId, canAssign: true}}/>
    </aside>
    <ConversationHistory history={[]} loadingHistory={false} formatDateTime={String} smsTab={channel}
      smsFromControl={<ContactFromNumberControl model={from} legacyNumber="" legacyOptions={inventory} onLegacyChange={()=>{}}/>}
      smsComposer={<DialerSmsComposer numbers={numbers} from={from} contactId={contactId} phone={phone}
        name="Synthetic Lead" text={text} blockReason={null} onChannelChange={setChannel} onChange={setText}
        onTemplates={()=>{}} onRefresh={()=>{}} savedIds={[]}/>}
      messageText={text} subjectText="" emailConnections={[]}
      selectedEmailConnectionId="" onEmailConnectionChange={()=>{}} onSmsTabChange={setChannel}
      onOpenTemplates={()=>{}} onSendMessage={()=>{}} onMessageChange={setText} onSubjectChange={()=>{}}/>
  </main>;
}
