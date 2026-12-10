import { Component, OnInit, ViewChild, AfterViewInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Location, CommonModule, formatDate } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { DocenteService } from '../docente.service';

// Biblioteca para exportar Excel
import * as ExcelJS from 'exceljs';

// Módulos de Material Design
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTableModule, MatTableDataSource } from '@angular/material/table';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';

import { QrCodeDisplayComponent } from '../qr-code-display/qr-code-display.component';
import { RegistroManualComponent } from '../registro-manual/registro-manual.component';
import { ConfirmationDialogComponent } from '../../shared/confirmation-dialog/confirmation-dialog.component';

@Component({
  selector: 'app-asistencia',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatCardModule,
    MatIconModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatDialogModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatTooltipModule
  ],
  templateUrl: './asistencia.component.html',
  styleUrls: ['./asistencia.component.css']
})

export class AsistenciaComponent implements OnInit, AfterViewInit {

  tituloConferencia: string = 'Cargando...';
  nombreGrupo: string = 'Cargando...';
  carreraGrupo: string = '...';
  contadorAsistencia: number = 0;
  totalAlumnos: number = 0;
  idConferencia: number | null = null;
  idGrupo: number | null = null;
  isLoading = true;
  alumnosDelGrupo: any[] = [];

  exportandoExcel = false;

  filterValue: string = '';

  displayedColumns: string[] = [
    'nombre',
    'numControl',
    'fechaRegistro',
    'fechaSalida',
    'acciones'
  ];

  dataSource = new MatTableDataSource<any>();

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;

  constructor(
    private route: ActivatedRoute,
    private docenteService: DocenteService,
    private location: Location,
    public dialog: MatDialog,
    private snackBar: MatSnackBar
  ) {}

  ngOnInit(): void {

    this.isLoading = true;

    this.idConferencia = +this.route.snapshot.paramMap.get('id')!;

    this.docenteService.getMiGrupo().subscribe({

      next: (data) => {

        if (!data || !data.grupo) {
          this.mostrarNotificacion(
            'No se pudo obtener el grupo.',
            'error'
          );
          this.isLoading = false;
          return;
        }

        this.idGrupo = data.grupo.id_grupo;
        this.nombreGrupo = data.grupo.nombre;
        this.carreraGrupo = data.grupo.carrera;
        this.totalAlumnos = data.grupo.alumnos?.length || 0;
        this.alumnosDelGrupo = data.grupo.alumnos || [];

        const miConferencia = data.grupo.conferencias?.find(
          (c: any) => c.id_conferencia == this.idConferencia
        );

        this.tituloConferencia =
          miConferencia?.nombre_conferencia ||
          'Detalle de Conferencia';

        this.cargarAsistencias();

      },

      error: (err) => {

        console.error('Error al cargar datos del grupo:', err);

        this.mostrarNotificacion(
          'Error al cargar datos del grupo',
          'error'
        );

        this.isLoading = false;

      }

    });

  }

  ngAfterViewInit(): void {

    this.dataSource.paginator = this.paginator;
    this.dataSource.sort = this.sort;

  }

  cargarAsistencias(): void {

    if (!this.idConferencia || !this.idGrupo) {
      this.isLoading = false;
      return;
    }

    this.docenteService.getAsistencias(
      this.idConferencia,
      this.idGrupo
    ).subscribe({

      next: (asistencias) => {

        this.dataSource.data = asistencias;
        this.contadorAsistencia = asistencias.length;
        this.isLoading = false;

        setTimeout(() => {

          if (this.paginator) {
            this.dataSource.paginator = this.paginator;
          }

          if (this.sort) {
            this.dataSource.sort = this.sort;
          }

        });

      },

      error: (err) => {

        console.error('Error al cargar asistencias:', err);

        this.mostrarNotificacion(
          'No se pudieron cargar las asistencias',
          'error'
        );

        this.isLoading = false;

      }

    });

  }

  applyFilter(): void {

    const filterValue = this.filterValue;

    this.dataSource.filter =
      filterValue.trim().toLowerCase();

    if (this.dataSource.paginator) {
      this.dataSource.paginator.firstPage();
    }

  }

  abrirModalQR(): void {

    this.dialog.open(QrCodeDisplayComponent, {

      width: '400px',

      data: {

        idConferencia: this.idConferencia,
        idGrupo: this.idGrupo,
        nombreConferencia: this.tituloConferencia,
        nombreGrupo: this.nombreGrupo

      }

    });

  }

  abrirModalQRSalida(): void {

    if (this.idConferencia === null) {

      alert('No se encontró la conferencia.');
      return;

    }

    this.docenteService.getExitQrCode(
      this.idConferencia
    ).subscribe({

      next: (response) => {

        this.dialog.open(QrCodeDisplayComponent, {

          width: '400px',

          data: {

            idConferencia: this.idConferencia,
            idGrupo: this.idGrupo,
            nombreConferencia: this.tituloConferencia,
            nombreGrupo: this.nombreGrupo,
            qrCodeBase64: response.qr_code

          }

        });

      },

      error: (error) => {

        console.error(
          'Error al generar QR de salida:',
          error
        );

        alert('No se pudo generar el código QR de salida.');

      }

    });

  }

  // IMPLEMENTACIÓN DE EXPORTACIÓN DE ASISTENCIAS EN EXCEL

  async exportarExcel(): Promise<void> {

    if (this.exportandoExcel || this.isLoading) {
      return;
    }

    if (this.dataSource.data.length === 0) {

      this.mostrarNotificacion(
        'No hay asistencias para exportar',
        'error'
      );

      return;

    }

    this.exportandoExcel = true;

    try {

      // Crear libro de Excel
      const workbook = new ExcelJS.Workbook();

      workbook.creator = 'Instituto Tecnológico de Salina Cruz';
      workbook.created = new Date();

      // Crear hoja de trabajo
      const worksheet = workbook.addWorksheet('Asistencias');

      // Ocultar líneas de cuadrícula
      worksheet.views = [
        {
          showGridLines: false,
          state: 'frozen',
          ySplit: 8
        }
      ];

      // Configurar ancho de las columnas
      worksheet.columns = [
        { width: 8 },
        { width: 48 },
        { width: 22 },
        { width: 25 },
        { width: 25 },
        { width: 24 }
      ];

      // Encabezado institucional
      worksheet.mergeCells('A1:F1');

      const titulo = worksheet.getCell('A1');

      titulo.value = 'INSTITUTO TECNOLÓGICO DE SALINA CRUZ';

      titulo.font = {
        name: 'Arial',
        size: 16,
        bold: true,
        color: { argb: 'FFFFFFFF' }
      };

      titulo.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF002244' }
      };

      titulo.alignment = {
        horizontal: 'center',
        vertical: 'middle'
      };

      worksheet.getRow(1).height = 35;

      // Título del reporte
      worksheet.mergeCells('A2:F2');

      const subtitulo = worksheet.getCell('A2');

      subtitulo.value = 'REPORTE DE ASISTENCIA A CONFERENCIAS';

      subtitulo.font = {
        name: 'Arial',
        size: 13,
        bold: true,
        color: { argb: 'FF002244' }
      };

      subtitulo.alignment = {
        horizontal: 'center',
        vertical: 'middle'
      };

      worksheet.getRow(2).height = 28;

      // Información de la conferencia
      worksheet.mergeCells('A3:F3');

      worksheet.getCell('A3').value =
        'Conferencia: ' + this.tituloConferencia;

      worksheet.mergeCells('A4:F4');

      worksheet.getCell('A4').value =
        'Grupo: ' + this.nombreGrupo;

      worksheet.mergeCells('A5:F5');

      worksheet.getCell('A5').value =
        'Carrera: ' + this.carreraGrupo;

      worksheet.mergeCells('A6:F6');

      worksheet.getCell('A6').value =
        'Asistencias registradas: ' +
        this.dataSource.data.length +
        ' de ' +
        this.totalAlumnos +
        ' alumnos';

      worksheet.mergeCells('A7:F7');

      worksheet.getCell('A7').value =
        'Fecha de exportación: ' +
        formatDate(new Date(), 'dd-MM-yyyy HH:mm', 'en-US');

      for (let i = 3; i <= 7; i++) {

        worksheet.getRow(i).height = 23;

        worksheet.getCell(`A${i}`).font = {
          name: 'Arial',
          size: 11,
          bold: true
        };

        worksheet.getCell(`A${i}`).alignment = {
          vertical: 'middle',
          wrapText: true
        };

      }

      // Encabezados de la tabla
      const encabezados = worksheet.getRow(8);

      encabezados.values = [
        'No.',
        'Nombre completo',
        'Número de control',
        'Fecha y hora de entrada',
        'Fecha y hora de salida',
        'Estado'
      ];

      encabezados.height = 30;

      encabezados.eachCell((cell) => {

        cell.font = {
          name: 'Arial',
          bold: true,
          color: { argb: 'FFFFFFFF' }
        };

        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF0056A6' }
        };

        cell.alignment = {
          horizontal: 'center',
          vertical: 'middle',
          wrapText: true
        };

      });

      // Agregar todos los registros de asistencia
      this.dataSource.data.forEach((asistencia, index) => {

        const nombre =
          asistencia.alumno?.nombre ||
          asistencia.alumno?.NOMBRE ||
          'Sin nombre';

        const numeroControl = String(
          asistencia.num_control ?? ''
        );

        const entrada = asistencia.fecha_registro
          ? formatDate(
              asistencia.fecha_registro,
              'dd-MM-yyyy HH:mm',
              'en-US'
            )
          : 'Sin registrar';

        const salida = asistencia.fecha_salida
          ? formatDate(
              asistencia.fecha_salida,
              'dd-MM-yyyy HH:mm',
              'en-US'
            )
          : 'Sin registrar';

        const estado = asistencia.fecha_salida
          ? 'Entrada y salida'
          : 'Solo entrada';

        const fila = worksheet.addRow([
          index + 1,
          nombre,
          numeroControl,
          entrada,
          salida,
          estado
        ]);

        fila.height = 24;

        // Mantener el número de control como texto
        fila.getCell(3).numFmt = '@';

        fila.eachCell((cell, colNumber) => {

          cell.font = {
            name: 'Arial',
            size: 11
          };

          cell.alignment = {
            vertical: 'middle',
            horizontal: colNumber === 2
              ? 'left'
              : 'center'
          };

          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE0E0E0' } },
            left: { style: 'thin', color: { argb: 'FFE0E0E0' } },
            bottom: { style: 'thin', color: { argb: 'FFE0E0E0' } },
            right: { style: 'thin', color: { argb: 'FFE0E0E0' } }
          };

          if (index % 2 === 0) {

            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFF2F6FC' }
            };

          }

        });

        // Color del estado de asistencia
        fila.getCell(6).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: {
            argb: asistencia.fecha_salida
              ? 'FFE2F0D9'
              : 'FFFFF2CC'
          }
        };

        fila.getCell(6).font = {
          name: 'Arial',
          bold: true,
          color: {
            argb: asistencia.fecha_salida
              ? 'FF217346'
              : 'FF9C6500'
          }
        };

      });

      // Agregar filtros a las columnas
      worksheet.autoFilter = {
        from: 'A8',
        to: `F${worksheet.rowCount}`
      };

      // Configuración de impresión
      worksheet.pageSetup = {
        paperSize: 9,
        orientation: 'landscape',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0
      };

      // Generar archivo Excel
      const buffer = await workbook.xlsx.writeBuffer();

      const blob = new Blob(
        [new Uint8Array(buffer)],
        {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        }
      );

      // Nombre del archivo
      const nombreArchivo =
        `Asistencias_${this.nombreGrupo}_${this.tituloConferencia}`
          .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
          .substring(0, 150) + '.xlsx';

      // Descargar archivo
      const url = window.URL.createObjectURL(blob);

      const link = document.createElement('a');

      link.href = url;
      link.download = nombreArchivo;

      document.body.appendChild(link);

      link.click();

      document.body.removeChild(link);

      setTimeout(() => {
        window.URL.revokeObjectURL(url);
      }, 1000);

      this.mostrarNotificacion(
        'Archivo Excel generado correctamente',
        'success'
      );

    } catch (error) {

      console.error('Error al exportar Excel:', error);

      this.mostrarNotificacion(
        'No se pudo generar el archivo Excel',
        'error'
      );

    } finally {

      this.exportandoExcel = false;

    }

  }

  volverAtras(): void {

    this.location.back();

  }

  eliminarAsistencia(asistencia: any): void {

    const nombreAlumno =
      asistencia.alumno?.nombre ||
      asistencia.alumno?.NOMBRE ||
      'este alumno';

    const dialogRef = this.dialog.open(
      ConfirmationDialogComponent,
      {

        width: '350px',

        data: {

          title: 'Confirmar Eliminación',

          message:
            `¿Estás seguro de que deseas eliminar la asistencia de "${nombreAlumno}"?`

        }

      }
    );

    dialogRef.afterClosed().subscribe(result => {

      if (result === true) {

        this.docenteService.deleteAsistencia(
          asistencia.id_asistencia
        ).subscribe({

          next: () => {

            this.mostrarNotificacion(
              'Asistencia eliminada correctamente',
              'success'
            );

            this.cargarAsistencias();

          },

          error: (err) => {

            console.error('Error al eliminar:', err);

            const mensaje =
              err.error?.message ||
              'Error desconocido al eliminar.';

            this.mostrarNotificacion(mensaje, 'error');

          }

        });

      }

    });

  }

  abrirModalRegistroManual(): void {

    const dialogRef = this.dialog.open(
      RegistroManualComponent,
      {

        width: '500px',

        data: {

          idConferencia: this.idConferencia,
          idGrupo: this.idGrupo,
          alumnosDelGrupo: this.alumnosDelGrupo,
          asistenciasActuales: this.dataSource.data

        }

      }
    );

    dialogRef.afterClosed().subscribe(result => {

      if (result === 'saved') {

        this.mostrarNotificacion(
          'Asistencia registrada manualmente',
          'success'
        );

        this.cargarAsistencias();

      }

    });

  }

  private mostrarNotificacion(
    mensaje: string,
    tipo: 'success' | 'error'
  ): void {

    this.snackBar.open(mensaje, 'Cerrar', {

      duration: 4000,
      horizontalPosition: 'center',
      verticalPosition: 'bottom',

      panelClass: tipo === 'error'
        ? ['snack-error']
        : ['snack-success']

    });

  }

}