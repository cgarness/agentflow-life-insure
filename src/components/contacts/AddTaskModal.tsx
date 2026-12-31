import React from 'react';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useOrganization } from '@/hooks/useOrganization';
import { useAuth } from '@/contexts/AuthContext';
import { tasksApi } from '@/lib/tasksApi';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/use-toast';
import { useEffect, useState } from 'react';
import { usersSupabaseApi } from '@/lib/supabase-users';
import { isLocalDateInputTodayOrLater, localDateInputToIso, todayLocalDateInput } from '@/lib/taskDates';

const taskSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  task_type: z.enum(['Send Quote', 'Follow Up', 'Check Application', 'Policy Review', 'General'], {
    required_error: 'Task type is required'
  }),
  // The picked date is a LOCAL calendar date (parsing 'YYYY-MM-DD' with `new Date()` reads it as UTC
  // midnight, which rejected "today" in US time zones).
  due_date: z.string().refine((val) => isLocalDateInputTodayOrLater(val), 'Due date must be today or in the future'),
  assigned_to: z.string().min(1, 'Assignee is required'),
  notes: z.string().optional()
});

interface AddTaskModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contactId: string;
  contactType: 'lead' | 'client' | 'recruit';
  agents: { id: string; firstName: string; lastName: string }[];
}

export function AddTaskModal({ open, onOpenChange, contactId, contactType, agents }: AddTaskModalProps) {
  const { organizationId } = useOrganization();
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [assignableAgents, setAssignableAgents] = useState<{ id: string; firstName: string; lastName: string }[]>(agents);

  useEffect(() => {
    if (!profile) return;
    
    if (profile.role === 'Admin' || profile.role === 'Super Admin' || profile.is_super_admin) {
      setAssignableAgents(agents);
    } else if (profile.role === 'Team Leader') {
      usersSupabaseApi.getDownlineAgents(profile.id, organizationId).then(downlines => {
        const self = agents.find(a => a.id === profile.id);
        const list = [...downlines];
        if (self && !list.some(a => a.id === self.id)) {
           list.unshift(self);
        }
        setAssignableAgents(list);
      }).catch(err => {
        console.error("Failed to fetch downline", err);
        const self = agents.find(a => a.id === profile.id);
        setAssignableAgents(self ? [self] : []);
      });
    } else {
      const self = agents.find(a => a.id === profile.id);
      setAssignableAgents(self ? [self] : []);
    }
  }, [profile, agents, organizationId]);

  const form = useForm<z.infer<typeof taskSchema>>({
    resolver: zodResolver(taskSchema),
    defaultValues: {
      title: '',
      task_type: 'Follow Up',
      due_date: todayLocalDateInput(),
      assigned_to: user?.id || '',
      notes: ''
    }
  });

  const mutation = useMutation({
    mutationFn: (values: z.infer<typeof taskSchema>) => {
      return tasksApi.createTask({
        title: values.title,
        assigned_to: values.assigned_to,
        task_type: values.task_type,
        notes: values.notes,
        // Persist local midnight of the picked date (timestamptz), not UTC midnight.
        due_date: localDateInputToIso(values.due_date) ?? values.due_date,
        organization_id: organizationId!,
        contact_id: contactId,
        contact_type: contactType
      });
    },
    onSuccess: () => {
      toast({ title: 'Task created successfully' });
      queryClient.invalidateQueries({ queryKey: ['tasks', contactId] });
      form.reset();
      onOpenChange(false);
    },
    onError: (err: any) => {
      toast({ title: 'Error creating task', description: err.message, variant: 'destructive' });
    }
  });

  const onSubmit = (values: z.infer<typeof taskSchema>) => {
    mutation.mutate(values);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Add Follow-Up Task</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Title</FormLabel>
                  <FormControl><Input {...field} placeholder="Send final quote..." /></FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="task_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Task Type</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl><SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="Send Quote">Send Quote</SelectItem>
                        <SelectItem value="Follow Up">Follow Up</SelectItem>
                        <SelectItem value="Check Application">Check Application</SelectItem>
                        <SelectItem value="Policy Review">Policy Review</SelectItem>
                        <SelectItem value="General">General</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="due_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Due Date</FormLabel>
                    <FormControl><Input type="date" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="assigned_to"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Assign To</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl><SelectTrigger><SelectValue placeholder="Select agent" /></SelectTrigger></FormControl>
                    <SelectContent>
                      {assignableAgents?.map(agent => (
                        <SelectItem key={agent.id} value={agent.id}>
                          {agent.firstName} {agent.lastName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes (Optional)</FormLabel>
                  <FormControl><Textarea {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex justify-end pt-4">
              <Button type="button" variant="outline" className="mr-2" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit" disabled={mutation.isPending}>Save Task</Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
