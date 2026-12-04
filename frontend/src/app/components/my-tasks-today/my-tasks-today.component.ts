import { Component, inject, signal, computed, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ShiftTasksService, ShiftTask, TaskProgress } from '../../services/shift-tasks.service';

@Component({
  selector: 'app-my-tasks-today',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './my-tasks-today.component.html',
  styleUrl: './my-tasks-today.component.scss',
})
export class MyTasksTodayComponent implements OnInit {
  private shiftTasksService = inject(ShiftTasksService);

  protected tasks = signal<ShiftTask[]>([]);
  protected progress = computed<TaskProgress>(() => {
    const list = this.tasks();
    const total = list.length;
    const completed = list.filter(t => t.status === 'completed').length;
    return {
      completed,
      total,
      percentage: total > 0 ? Math.round((completed / total) * 100) : 0,
    };
  });
  protected toggling = signal<string | null>(null);

  ngOnInit() {
    this.loadTasks();
  }

  private loadTasks() {
    this.shiftTasksService.getTodayTasks().subscribe(tasks => {
      this.tasks.set(tasks);
    });
  }

  protected toggleTask(task: ShiftTask) {
    const newStatus = task.status === 'completed' ? 'pending' : 'completed';
    this.toggling.set(task.id);

    this.shiftTasksService.updateTaskStatus(task.id, newStatus).subscribe({
      next: updated => {
        this.tasks.update(list =>
          list.map(t => (t.id === updated.id ? updated : t))
        );
        this.toggling.set(null);
      },
      error: () => {
        this.toggling.set(null);
      },
    });
  }
}
